// utils/robloxRestrictions.js
const { requireRobloxCreds } = require("./robloxCreds");
const { section } = require("./settings");

const API = "https://apis.roblox.com/cloud/v2/universes";

// Uses the Roblox universe and API key of the server the command was run in
async function call(method, userId, { body, query } = {}) {
  const { apiKey: key, universeId } = requireRobloxCreds();

  const url = new URL(`${API}/${universeId}/user-restrictions/${userId}`);
  for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, v);

  const res = await fetch(url, {
    method,
    headers: { "x-api-key": key, ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });

  if (res.status === 404) return null; // no restriction exists for this user
  if (!res.ok) throw Object.assign(new Error(`Roblox API responded ${res.status}`), { status: res.status });
  return res.json();
}

/** Returns the user's gameJoinRestriction, or null when they have none. */
const getRestriction = async (userId) => (await call("GET", userId))?.gameJoinRestriction ?? null;

/** Lifts the ban. Safe to call on a user who isn't banned. */
const liftRestriction = (userId) =>
  call("PATCH", userId, {
    query: { updateMask: "gameJoinRestriction" },
    body: { gameJoinRestriction: { active: false } },
  });

/** Normalizes a restriction into { state: "banned" | "expired" | "none", startsAt, expiresAt }. */
function getBanState(r) {
  if (!r?.active) return { state: "none" };

  const startsAt = r.startTime ? new Date(r.startTime) : null;
  const seconds = r.duration ? parseInt(r.duration, 10) : 0;
  const expiresAt = startsAt && seconds > 0 ? new Date(startsAt.getTime() + seconds * 1000) : null; // null = permanent

  if (expiresAt && expiresAt < new Date()) return { state: "expired", startsAt, expiresAt };
  return { state: "banned", startsAt, expiresAt };
}

function apiErrorMessage(error) {
  const maintainerId = section("gameBan").maintainerId;
  const contact = maintainerId ? `<@${maintainerId}>` : "an administrator";
  if (error?.code === "NOT_CONFIGURED") return `The Roblox API key or universe ID isn't set for this server. Please tell ${contact} to run \`/set-api-key\`.`;
  if (error?.status === 401 || error?.status === 403) {
    return `Roblox rejected the API key. It needs the \`universe.user-restriction\` read and write scopes. Please tell ${contact}.`;
  }
  if (error?.status === 429) return "Roblox is rate limiting requests. Wait a minute and try again.";
  return "An unexpected error occurred talking to Roblox. Check the bot console for details.";
}

module.exports = { getRestriction, liftRestriction, getBanState, apiErrorMessage };