// The bot used to serve one server, with its IDs in config.json. On startup this finds that server
// (the one that actually contains those channels/roles) and copies the values into its saved settings,
// once. Other servers are never touched, so they start with a clean setup.
const GuildSettings = require("../schemas/guildsettings");
const settings = require("./settings");
const { encrypt } = require("./secrets");
const { LEGACY } = require("./botConfig");

const collectIds = (value, out = new Set()) => {
  if (Array.isArray(value)) value.forEach((v) => collectIds(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => collectIds(v, out));
  else if (/^\d{17,20}$/.test(String(value))) out.add(String(value));
  return out;
};

async function seedLegacyServers(client) {
  const sections = LEGACY.sections;
  if (!Object.keys(sections).length) return;

  const ids = collectIds(sections);

  for (const guild of client.guilds.cache.values()) {
    try {
      const doc = await GuildSettings.findOne({ guildId: guild.id }).lean();
      if (doc?.legacySeeded) continue;

      const matches = [...ids].some((id) => guild.channels.cache.has(id) || guild.roles.cache.has(id));
      if (!matches) continue;

      const data = structuredClone(sections);
      if (LEGACY.UNIVERSE_ID && LEGACY.API_KEY) {
        data.roblox = { universeId: String(LEGACY.UNIVERSE_ID), apiKey: encrypt(LEGACY.API_KEY) };
      }
      data.wordFilter = { words: "lloyd", ...(sections.wordFilter ?? {}) };

      const count = await settings.fillMissing(guild.id, data);
      await GuildSettings.updateOne({ guildId: guild.id }, { $set: { legacySeeded: true } }, { upsert: true });
      console.info(`[SETTINGS] Imported ${count} legacy value(s) into ${guild.name} (${guild.id}).`);
    } catch (error) {
      console.error(`[SETTINGS] Legacy import failed for ${guild.name}:`, error.message);
    }
  }
}

module.exports = { seedLegacyServers };
