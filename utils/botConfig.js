// Bot-wide values (not per server). Environment variables win over config.json,
// so on a host you can keep secrets out of the file.
let file = {};
try {
  file = require("../config.json");
} catch (error) {
  if (error.code !== "MODULE_NOT_FOUND") throw error;
  console.warn("[CONFIG] config.json not found. Copy config.example.json to config.json and fill it in (or use environment variables).");
}

const pick = (envName, key = envName) => process.env[envName] ?? file[key];

/**
 * Passwords with characters like @ : / # ? must be percent-encoded in a MongoDB URL.
 * This encodes them for you, so pasting the plain password works.
 */
function fixMongoUrl(url) {
  if (typeof url !== "string") return url;
  const match = url.trim().match(/^(mongodb(?:\+srv)?:\/\/)(.*)$/s);
  if (!match) return url.trim();

  const [, scheme, afterScheme] = match;
  // Credentials end at the LAST "@" before the options (?...), so an "@" inside the password is fine
  const queryStart = afterScheme.indexOf("?");
  const head = queryStart === -1 ? afterScheme : afterScheme.slice(0, queryStart);
  const tail = queryStart === -1 ? "" : afterScheme.slice(queryStart);
  const at = head.lastIndexOf("@");
  if (at === -1) return url.trim();

  const credentials = head.slice(0, at);
  const hostAndPath = head.slice(at + 1);
  const colon = credentials.indexOf(":");
  const encode = (value) => (/%[0-9a-f]{2}/i.test(value) ? value : encodeURIComponent(value));

  const user = colon === -1 ? credentials : credentials.slice(0, colon);
  const password = colon === -1 ? null : credentials.slice(colon + 1);
  return `${scheme}${encode(user)}${password === null ? "" : `:${encode(password)}`}@${hostAndPath}${tail}`;
}

module.exports = {
  TOKEN: pick("TOKEN"),
  APP_ID: pick("APP_ID"),
  MONGOURL: fixMongoUrl(pick("MONGOURL")),
  OWNER_ID: pick("OWNER_ID") || "1441466040877060208",
  DEV_GUILD_ID: pick("DEV_GUILD_ID"),
  SECRETS_KEY: process.env.SECRETS_KEY ?? file.SECRETS_KEY,
  // "Sign in with Roblox" (one Roblox OAuth app for the whole bot, see CHANGES-8.md)
  ROBLOX_CLIENT_ID: pick("ROBLOX_CLIENT_ID"),
  ROBLOX_CLIENT_SECRET: pick("ROBLOX_CLIENT_SECRET"),
  PUBLIC_URL: pick("PUBLIC_URL"), // public https address that reaches this bot's web server, e.g. https://bc-bot.example.com
  PORT: Number(pick("PORT")) || 3000,
  SUPPORT_CONTACT: pick("SUPPORT_CONTACT"), // shown on the privacy page, e.g. a Discord invite or email
  // Old single-server Roblox credentials. Only used to seed the original server (see legacySeed.js).
  LEGACY: {
    UNIVERSE_ID: file.UNIVERSE_ID,
    API_KEY: process.env.ROBLOX_API_KEY ?? file.API_KEY,
    sections: file.legacy ?? {},
  },
  fixMongoUrl,
};