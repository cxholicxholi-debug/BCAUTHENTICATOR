// "Sign in with Roblox": Roblox's official OAuth 2.0 login. Roblox tells us which account the person
// really controls (the "sub" ID), without us ever seeing a password. Bios can no longer be read by bots.
const crypto = require("node:crypto");

const config = require("./botConfig");

const BASE = "https://apis.roblox.com/oauth/v1";
const TIMEOUT_MS = 10_000;
const CALLBACK_PATH = "/auth/roblox/callback";

class RobloxOAuthError extends Error {
  constructor(message, detail) {
    super(message);
    this.detail = detail;
  }
}

const b64url = (buffer) => buffer.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** The public address, only if it is something Roblox will accept (https, or localhost for testing). */
function publicUrl() {
  const raw = String(config.PUBLIC_URL ?? "").trim().replace(/\/+$/, "");
  return /^https:\/\/[^/]+/i.test(raw) || /^http:\/\/localhost(:\d+)?$/i.test(raw) ? raw : null;
}

const redirectUri = () => (publicUrl() ? `${publicUrl()}${CALLBACK_PATH}` : null);

const isConfigured = () => Boolean(config.ROBLOX_CLIENT_ID && publicUrl());

/** A fresh sign-in attempt: random state, plus a PKCE verifier and its challenge. */
function newSession() {
  const verifier = b64url(crypto.randomBytes(48)); // 64 characters
  return {
    state: crypto.randomBytes(32).toString("hex"),
    verifier,
    challenge: b64url(crypto.createHash("sha256").update(verifier).digest()),
  };
}

function authorizeUrl({ state, challenge }) {
  const url = new URL(`${BASE}/authorize`);
  url.search = new URLSearchParams({
    client_id: String(config.ROBLOX_CLIENT_ID),
    redirect_uri: redirectUri(),
    scope: "openid", // only the account ID: the least Roblox lets us ask for
    response_type: "code",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  }).toString();
  return url.toString();
}

async function post(path, form) {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams(form).toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, body };
}

/** Trades the one-time code Roblox sent back for tokens. Codes work once and expire after a minute. */
async function exchangeCode({ code, verifier }) {
  const form = { grant_type: "authorization_code", code, code_verifier: verifier, client_id: String(config.ROBLOX_CLIENT_ID) };
  if (config.ROBLOX_CLIENT_SECRET) form.client_secret = String(config.ROBLOX_CLIENT_SECRET);

  let result;
  try {
    result = await post("/token", form);
  } catch {
    throw new RobloxOAuthError("UNREACHABLE");
  }
  if (!result.ok || !result.body?.access_token) {
    throw new RobloxOAuthError("TOKEN_REJECTED", `${result.status} ${result.body?.error ?? ""} ${result.body?.error_description ?? ""}`.trim());
  }
  return result.body;
}

/** { sub, ... }: "sub" is the Roblox user ID, the only value that never changes. */
async function getUserInfo(accessToken) {
  let res;
  try {
    res = await fetch(`${BASE}/userinfo`, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new RobloxOAuthError("UNREACHABLE");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !/^\d{1,20}$/.test(String(body?.sub ?? ""))) {
    throw new RobloxOAuthError("USERINFO_REJECTED", String(res.status));
  }
  return body;
}

/** We only need the account ID once, so end the authorization right away. Never throws. */
async function revoke(refreshToken) {
  if (!refreshToken) return;
  const form = { token: refreshToken, client_id: String(config.ROBLOX_CLIENT_ID) };
  if (config.ROBLOX_CLIENT_SECRET) form.client_secret = String(config.ROBLOX_CLIENT_SECRET);
  await post("/token/revoke", form).catch(() => {});
}

module.exports = {
  CALLBACK_PATH,
  RobloxOAuthError,
  publicUrl,
  redirectUri,
  isConfigured,
  newSession,
  authorizeUrl,
  exchangeCode,
  getUserInfo,
  revoke,
};