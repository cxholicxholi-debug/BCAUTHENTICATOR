const { PermissionFlagsBits } = require("discord.js");

const GuildSettings = require("../schemas/guildsettings");
const { currentGuildId } = require("./context");

// Only harmless defaults live here. Every role, channel and ID is per server and starts empty,
// so a new server never inherits another server's setup.
const DEFAULTS = {
  ssu: { cooldownHours: 2 },
  banAppeals: { cooldownDays: 7 },
  infractions: { strikeThreshold: 3 },
  sessions: { reminderMinutes: 15 },
  staffApplications: { panelColor: 5793266 },
  branding: { serverName: "British Columbia, Canada" },
};

// guildId -> saved values. Everything is read from memory, so lookups stay synchronous.
const cache = new Map();

/** Call once after the database connects. */
async function init() {
  const docs = await GuildSettings.find().lean();
  for (const doc of docs) cache.set(doc.guildId, doc.values ?? {});
  console.info(`[SETTINGS] Loaded settings for ${docs.length} server(s).`);
}

/**
 * One section of settings, e.g. section("tickets").
 * Without a guildId it uses the server the current interaction or event belongs to.
 */
function section(name, guildId = currentGuildId()) {
  return { ...(DEFAULTS[name] ?? {}), ...(guildId ? cache.get(guildId)?.[name] ?? {} : {}) };
}

const get = (name, key, guildId) => section(name, guildId)[key];

async function set(guildId, name, key, value, updatedBy) {
  await GuildSettings.updateOne(
    { guildId },
    { $set: { [`values.${name}.${key}`]: value, ...(updatedBy && { updatedBy }) } },
    { upsert: true }
  );

  const values = cache.get(guildId) ?? {};
  (values[name] ??= {})[key] = value;
  cache.set(guildId, values);
}

/** Saves values that are not set yet, never overwriting what a server already chose. */
async function fillMissing(guildId, data) {
  const current = cache.get(guildId) ?? {};
  const $set = {};
  for (const [name, fields] of Object.entries(data)) {
    for (const [key, value] of Object.entries(fields)) {
      // A key that exists at all (even cleared to null) was a deliberate choice, so it is left alone
      if ((current[name] && key in current[name]) || !isSet(value)) continue;
      $set[`values.${name}.${key}`] = value;
      (current[name] ??= {})[key] = value;
    }
  }
  if (!Object.keys($set).length) return 0;
  await GuildSettings.updateOne({ guildId }, { $set }, { upsert: true });
  cache.set(guildId, current);
  return Object.keys($set).length;
}

/** Forget a server's settings from memory (the saved copy stays in the database). */
const forget = (guildId) => cache.delete(guildId);

const isSet = (v) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0);

const isAdmin = (interaction) => Boolean(interaction.memberPermissions?.has(PermissionFlagsBits.Administrator));

module.exports = { init, section, get, set, fillMissing, forget, isSet, isAdmin, DEFAULTS };
