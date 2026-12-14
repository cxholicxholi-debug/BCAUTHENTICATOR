const crypto = require("node:crypto");

const API_TIMEOUT_MS = 8000;

// 3-20 chars, letters/numbers/underscore, max one underscore, not at start/end
const USERNAME_RE = /^(?!_)(?!.*_.*_)[A-Za-z0-9_]{3,20}(?<!_)$/;

// Word codes survive Roblox's text filter. Random digits can get censored to ####
const WORDS = [
  "amber","anchor","apple","arrow","aspen","badge","basil","beach","berry","birch","blaze","bloom",
  "brick","brook","cedar","cliff","cloud","clover","coral","crane","daisy","delta","dune","eagle",
  "ember","falcon","fern","field","flint","forest","frost","garnet","glade","grove","harbor","hazel",
  "heron","iris","ivory","jade","juniper","lake","lemon","lilac","lunar","maple","meadow","mist",
  "moss","oasis","olive","onyx","otter","pearl","pine","plum","quartz","raven","reed","river",
  "sage","stone","tulip","willow",
];

class RobloxError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

async function request(url, options = {}) {
  let res;
  try {
    res = await fetch(url, { ...options, signal: AbortSignal.timeout(API_TIMEOUT_MS) });
  } catch {
    throw new RobloxError("UNREACHABLE");
  }

  if (res.status === 429) throw new RobloxError("RATE_LIMITED");
  if (res.status === 404) return null;
  if (!res.ok) throw new RobloxError("API_ERROR");

  return res.json();
}

async function findUserByUsername(username) {
  const json = await request("https://users.roblox.com/v1/usernames/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    // Banned accounts are returned too, so we can reject them with a clear message
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
  });
  return json?.data?.[0] ?? null;
}

const getUserById = (id, { fresh = false } = {}) =>
  request(
    `https://users.roblox.com/v1/users/${id}${fresh ? `?_=${Date.now()}` : ""}`,
    fresh ? { headers: { "Cache-Control": "no-cache" } } : {}
  );

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Like getUserById, but asks Roblox for a new copy instead of one it saved a moment ago (bios update slowly). */
async function getFreshUser(id) {
  try {
    return await getUserById(id, { fresh: true });
  } catch (err) {
    if (err.code === "API_ERROR") return getUserById(id); // in case Roblox dislikes the extra parameter
    throw err;
  }
}

async function getGroup(id) {
  try {
    return await request(`https://groups.roblox.com/v1/groups/${id}`);
  } catch (err) {
    if (err.code === "API_ERROR") return null; // Roblox answers 400 for invalid ids
    throw err;
  }
}

/** [{ group: { id, name }, role: { id, name, rank } }] */
async function getGroupRoles(userId) {
  const json = await request(`https://groups.roblox.com/v2/users/${userId}/groups/roles`);
  return json?.data ?? [];
}

/** Headshot URL, or null. Never throws, the avatar is cosmetic. */
async function getAvatar(userId) {
  try {
    const json = await request(
      `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${userId}&size=150x150&format=Png&isCircular=false`
    );
    const item = json?.data?.[0];
    return item?.state === "Completed" ? item.imageUrl : null;
  } catch {
    return null;
  }
}

const accountAgeDays = (created) =>
  Math.max(0, Math.floor((Date.now() - new Date(created).getTime()) / 86_400_000));

function generateCode() {
  return Array.from({ length: 4 }, () => WORDS[crypto.randomInt(WORDS.length)]).join("-");
}

// "Maple, Otter - lunar/brick" still matches maple-otter-lunar-brick
const normalize = (s) => String(s ?? "").toLowerCase().replace(/[^a-z]+/g, " ").trim();
const bioHasCode = (bio, code) => ` ${normalize(bio)} `.includes(` ${normalize(code)} `);

/** What the bot sees in a bio, so a failed check can say exactly what is wrong. */
function diagnoseBio(bio, code) {
  const text = String(bio ?? "");
  const wanted = normalize(code).split(" ");
  const seen = new Set(normalize(text).split(" "));

  return {
    empty: !text.trim(),
    found: wanted.filter((word) => seen.has(word)),
    missing: wanted.filter((word) => !seen.has(word)),
    filtered: /#{2,}/.test(text), // Roblox replaces text it filters with ####
    snippet: text.replace(/\s+/g, " ").replace(/`/g, "'").trim().slice(0, 100),
  };
}

function describeError(err) {
  switch (err?.code) {
    case "RATE_LIMITED":
      return "Roblox is rate limiting requests right now. Try again in a minute.";
    case "UNREACHABLE":
      return "I couldn't reach Roblox. Try again in a moment.";
    default:
      return "Something went wrong talking to Roblox. Try again shortly.";
  }
}

module.exports = {
  USERNAME_RE,
  RobloxError,
  findUserByUsername,
  getUserById,
  getFreshUser,
  sleep,
  diagnoseBio,
  getGroup,
  getGroupRoles,
  getAvatar,
  accountAgeDays,
  generateCode,
  bioHasCode,
  describeError,
};