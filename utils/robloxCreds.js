// Each server uses its own Roblox universe and Open Cloud API key.
const { section } = require("./settings");
const { decrypt } = require("./secrets");
const { currentGuildId } = require("./context");

/** { universeId, apiKey } for a server. Missing values are returned as null. */
function getRobloxCreds(guildId = currentGuildId()) {
  const cfg = section("roblox", guildId);
  let apiKey = null;
  try {
    apiKey = cfg.apiKey ? decrypt(cfg.apiKey) : null;
  } catch (error) {
    console.error(`[ROBLOX] ${error.message}`);
  }
  return { universeId: cfg.universeId ? String(cfg.universeId).trim() : null, apiKey: apiKey?.trim() || null };
}

function requireRobloxCreds(guildId = currentGuildId()) {
  const creds = getRobloxCreds(guildId);
  if (!creds.universeId || !creds.apiKey) {
    throw Object.assign(new Error("Roblox API key or universe ID is not configured for this server"), { code: "NOT_CONFIGURED" });
  }
  return creds;
}

const SETUP_HELP = "Roblox isn't set up for this server yet. An administrator needs to run `/set-api-key` (API key + universe ID).";

/** Creds for the interaction's server, or replies with setup help and returns null. */
async function credsOrReply(interaction, { needKey = true } = {}) {
  const creds = getRobloxCreds(interaction.guildId);
  if (creds.universeId && (creds.apiKey || !needKey)) return creds;

  const { respond } = require("./ui");
  await respond(interaction, "error", SETUP_HELP);
  return null;
}

module.exports = { getRobloxCreds, requireRobloxCreds, credsOrReply, SETUP_HELP };
