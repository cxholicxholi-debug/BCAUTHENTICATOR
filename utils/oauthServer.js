// The small web server behind "Sign in with Roblox". Roblox sends the person back here after they log in.
// It also serves the home, privacy and terms pages that Roblox asks for when an OAuth app is reviewed.
const http = require("node:http");
const { InteractionWebhook } = require("discord.js");

const config = require("./botConfig");
const robloxOAuth = require("./robloxOAuth");
const roblox = require("./roblox");
const core = require("./verifyCore");
const ui = require("./verifyUI");
const { notice, V2 } = require("./ui");
const { runWithGuild } = require("./context");
const VerifyOAuth = require("../schemas/verifyOAuth");

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/* ---------- pages ---------- */

const page = (status, title, body) => ({
  status,
  html: `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
:root{color-scheme:light dark;--bg:#f4f5f7;--card:#fff;--text:#1d1f23;--muted:#5f6670}
@media (prefers-color-scheme:dark){:root{--bg:#16181c;--card:#1f2227;--text:#eceef1;--muted:#a3a9b3}}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:var(--bg);color:var(--text);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:16px;box-sizing:border-box}
main{max-width:640px;width:100%;background:var(--card);border-radius:14px;padding:28px;box-shadow:0 2px 14px rgba(0,0,0,.12)}
h1{margin:0 0 12px;font-size:1.5rem}h2{margin:22px 0 6px;font-size:1.1rem}p,li{color:var(--muted)}li{margin:4px 0}a{color:inherit}
</style></head><body><main>${body}</main></body></html>`,
});

const message = (status, title, lines) =>
  page(status, title, `<h1>${esc(title)}</h1>${lines.map((l) => `<p>${esc(l)}</p>`).join("")}`);

const contact = () =>
  config.SUPPORT_CONTACT
    ? esc(config.SUPPORT_CONTACT)
    : "the staff of the Discord server you verified in, or the owner of this bot on Discord";

const botName = (client) => esc(client?.user?.username ?? "This bot");

const homePage = (client) =>
  page(
    200,
    "Roblox verification",
    `<h1>${botName(client)}</h1>
<p>This is a Discord bot that links a member's Discord account to their Roblox account, so a community can give the right roles and nickname.</p>
<p>To verify, press the <strong>Verify</strong> button in the Discord server and approve the Roblox sign-in. You never share your password.</p>
<p><a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of service</a></p>`
  );

const privacyPage = (client) =>
  page(
    200,
    "Privacy policy",
    `<h1>Privacy policy</h1><p>Last updated: December 2026</p>
<h2>What we receive</h2>
<p>When you choose "Sign in with Roblox", Roblox tells us <strong>your Roblox user ID</strong>. We then read your public Roblox username, display name, account creation date and public group ranks from Roblox. We also keep your Discord user ID and the ID of the Discord server you verified in.</p>
<h2>What we never receive</h2>
<ul><li>Your Roblox password or login cookie</li><li>Your email address, Robux, inventory or messages</li></ul>
<p>The sign-in only asks Roblox for the "openid" permission. We use the access it gives once and then end that authorization. We do not keep the access or refresh tokens.</p>
<h2>How we use it</h2>
<p>Only to link your Discord account to your Roblox account in that server, and to give the roles and nickname the server's staff have chosen. Staff of that server can look up which Roblox account is linked to a member. We do not sell or share it with anyone else.</p>
<h2>How long we keep it</h2>
<p>The link is kept while you are verified in the server. Verification history entries are removed after about 180 days. Staff can unlink you at any time, and the sign-in attempts used during verification expire within 10 minutes.</p>
<h2>Where it is stored</h2>
<p>In a database hosted by MongoDB Atlas. Roblox and Discord handle the data they hold under their own policies.</p>
<h2>Your choices</h2>
<p>To have your link removed or to ask a question, contact ${contact()}. You can also remove the app's access in your Roblox account settings, under Connected Apps.</p>
<p><a href="/">Back</a> · <a href="/terms">Terms of service</a></p>`
  );

const termsPage = () =>
  page(
    200,
    "Terms of service",
    `<h1>Terms of service</h1><p>Last updated: December 2026</p>
<p>This bot helps Discord communities confirm which Roblox account a member controls. By signing in you agree to these terms.</p>
<h2>Use</h2>
<ul><li>Only verify an account that is yours.</li><li>Do not try to bypass, overload or abuse the service.</li><li>Server staff decide who gets verified and may refuse or remove a link at any time.</li></ul>
<h2>No guarantee</h2>
<p>The service is provided as it is, without promises that it is always available or error-free. It is not made by or affiliated with Roblox Corporation or Discord Inc.</p>
<h2>Changes</h2>
<p>These terms and the <a href="/privacy">privacy policy</a> may change. The date at the top shows the latest version. Questions: ${contact()}.</p>
<p><a href="/">Back</a></p>`
  );

/* ---------- the sign-in coming back from Roblox ---------- */

// Replaced in tests. Updates the private "Sign in with Roblox" message in Discord (valid for 15 minutes).
const hooks = {
  async editOriginal(client, session, containers) {
    try {
      const webhook = new InteractionWebhook(client, session.AppId, session.Token);
      await webhook.editMessage("@original", { components: containers, flags: V2 });
    } catch {
      // The message may be gone or older than 15 minutes. The web page still tells the person what happened.
    }
  },
};

async function finish(client, session, code) {
  const guild = client.guilds.cache.get(session.Guild);
  if (!guild) return message(400, "Server not found", ["I'm no longer in that Discord server."]);

  const verifyConfig = await core.getConfig(guild.id);
  if (!verifyConfig?.Enabled) {
    await hooks.editOriginal(client, session, [notice("info", "Verification is paused right now. Check back soon.")]);
    return message(200, "Verification is paused", ["Go back to Discord and try again later."]);
  }

  const member = await guild.members.fetch(session.User).catch(() => null);
  if (!member) return message(400, "You left the server", ["Join the Discord server again, then press Verify."]);

  const tokens = await robloxOAuth.exchangeCode({ code, verifier: session.Verifier });
  const info = await robloxOAuth.getUserInfo(tokens.access_token);
  robloxOAuth.revoke(tokens.refresh_token); // not awaited on purpose

  const robloxId = Number(info.sub);
  const profile =
    (await roblox.getFreshUser(robloxId)) ?? {
      id: robloxId,
      name: info.preferred_username ?? info.name ?? String(robloxId),
      displayName: info.nickname ?? null,
      created: info.created_at ? new Date(Number(info.created_at) * 1000).toISOString() : new Date().toISOString(),
      isBanned: false,
    };

  const outcome = await core.withLock(
    `oauth:${guild.id}:${member.id}`,
    async () => {
      const check = await core.evaluate({ guild, config: verifyConfig, discordId: member.id, profile });
      if (check.problems.length) return { problems: check.problems };
      const result = await core.linkMember({ guild, member, config: verifyConfig, profile, groups: check.groups, method: "oauth" });
      return { check, result };
    },
    () => ({ busy: true })
  );

  if (outcome.busy) return message(200, "Already working on it", ["Give it a few seconds, then check Discord."]);

  if (outcome.problems) {
    await hooks.editOriginal(client, session, [ui.problemsCard(outcome.problems)]);
    return message(200, "You can't verify yet", ["Go back to Discord to see why."]);
  }

  const { check, result } = outcome;
  const avatar = await roblox.getAvatar(profile.id);
  await hooks.editOriginal(client, session, [ui.successCard({ profile, avatar, config: verifyConfig, result })]);

  const extra = [`**Account age** ${check.age} days`, "**Method** Sign in with Roblox"];
  if (check.membership) {
    extra.push(`**Group** ${check.membership.group.name} · ${check.membership.role.name} (rank ${check.membership.role.rank})`);
  }
  await ui.sendLog(
    guild,
    verifyConfig,
    ui.logCard({ title: "✅ Member verified", discordId: member.id, robloxId: profile.id, robloxName: profile.name, avatar, extra })
  );

  return message(200, "You're verified!", [`Linked to the Roblox account ${profile.name}.`, "You can close this tab and go back to Discord."]);
}

/** Handles /auth/roblox/callback. Returns { status, html }. */
async function handleCallback(client, query) {
  const state = String(query.state ?? "");
  if (!/^[a-f0-9]{64}$/.test(state)) return message(400, "Invalid link", ["Go back to Discord and press Verify to start again."]);

  // Deleting it here means every sign-in link can only ever be used once
  const session = await VerifyOAuth.findOneAndDelete({ State: state });
  if (!session || session.ExpiresAt < new Date()) {
    return message(400, "This sign-in link expired", ["Go back to Discord and press Verify to get a new one."]);
  }

  if (query.error) {
    await hooks.editOriginal(client, session, [notice("info", "Sign-in cancelled. Press **Verify** to try again.")]);
    return message(200, "Sign-in cancelled", ["You can close this tab and go back to Discord."]);
  }

  const code = String(query.code ?? "");
  if (!code || code.length > 2048) return message(400, "Invalid link", ["Go back to Discord and press Verify to start again."]);

  try {
    return await runWithGuild(session.Guild, () => finish(client, session, code));
  } catch (error) {
    let text = "Something went wrong. Press **Verify** to try again.";

    if (error instanceof core.VerifyError) text = error.message;
    else if (error instanceof robloxOAuth.RobloxOAuthError) {
      console.error(`[OAUTH] ${error.message}${error.detail ? `: ${error.detail}` : ""}`);
      text =
        error.message === "UNREACHABLE"
          ? "I couldn't reach Roblox. Press **Verify** to try again in a moment."
          : "Roblox didn't accept the sign-in (the link may have been used twice or taken too long). Press **Verify** to try again.";
    } else if (error instanceof roblox.RobloxError) text = roblox.describeError(error);
    else if (error?.code === 11000) text = "That Roblox account is already linked to another member.";
    else console.error("[OAUTH] Callback error:", error);

    await hooks.editOriginal(client, session, [notice("error", text)]);
    return message(400, "Couldn't verify", ["Go back to Discord for details."]);
  }
}

/* ---------- the server ---------- */

const hits = new Map(); // ip -> request times
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 60;
}
setInterval(() => hits.clear(), 10 * 60_000).unref();

function send(res, req, { status, html }, type = "text/html; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  });
  res.end(req.method === "HEAD" ? undefined : html);
}

async function route(client, req, res) {
  try {
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, req, message(405, "Not allowed", ["Use a browser to open this page."]));
    if ((req.url ?? "").length > 4096) return send(res, req, message(414, "Link too long", ["That link is too long."]));

    const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "").split(",")[0].trim();
    if (limited(ip)) return send(res, req, message(429, "Too many requests", ["Wait a minute and try again."]));

    const url = new URL(req.url ?? "/", "http://localhost");

    switch (url.pathname) {
      case "/":
        return send(res, req, homePage(client));
      case "/privacy":
        return send(res, req, privacyPage(client));
      case "/terms":
        return send(res, req, termsPage());
      case "/healthz":
        return send(res, req, { status: 200, html: "ok" }, "text/plain; charset=utf-8");
      case robloxOAuth.CALLBACK_PATH:
        return send(res, req, await handleCallback(client, Object.fromEntries(url.searchParams)));
      default:
        return send(res, req, message(404, "Not found", ["There is nothing at this address."]));
    }
  } catch (error) {
    console.error("[OAUTH] Web server error:", error);
    send(res, req, message(500, "Something went wrong", ["Try again in a moment."]));
  }
}

/** Starts the web server. Does nothing (and says why) if PUBLIC_URL is not set. */
function start(client) {
  if (!robloxOAuth.publicUrl()) {
    console.warn("[OAUTH] PUBLIC_URL is not set (it must start with https://), so 'Sign in with Roblox' is off. See CHANGES-8.md.");
    return null;
  }
  if (!config.ROBLOX_CLIENT_ID) console.warn("[OAUTH] ROBLOX_CLIENT_ID is not set: the web pages work, but Sign in with Roblox stays off until it is.");

  const server = http.createServer((req, res) => route(client, req, res));
  server.requestTimeout = 15_000;
  server.headersTimeout = 10_000;
  server.on("error", (error) => console.error(`[OAUTH] Web server error: ${error.message}${error.code === "EADDRINUSE" ? ` (port ${config.PORT} is already in use, set PORT to another number)` : ""}`));
  server.listen(config.PORT, "0.0.0.0", () => console.log(`[OAUTH] Web server on port ${config.PORT}. Roblox redirect URL: ${robloxOAuth.redirectUri()}`));
  return server;
}

module.exports = { start, handleCallback, route, hooks };