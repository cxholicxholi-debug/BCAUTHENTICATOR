// discord.js v14.19+
// Builds, posts and live-updates the directory embeds.
const fs = require("node:fs");
const path = require("node:path");
const { EmbedBuilder } = require("discord.js");
const { DIRECTORIES, LINK_TYPES, NOTE, DEFAULT_COLOR, DEFAULT_NOTE_COLOR, fieldKey } = require("./directoryEntries");
const { REGISTRY } = require("./settingsRegistry");
const { get } = require("./settings");

// Default link icons. Overridden by the emoji settings in /settings -> Directory.
const DEFAULT_ICONS = {
  discord: "<:discord:1581381584190439474>",
  roblox: "<:roblox:1581381516074688542>",
  link: "",
};

/** Reads every field of one section through the existing settings store. */
async function readSection(guildId, section) {
  const out = {};
  for (const key of Object.keys(REGISTRY[section]?.fields ?? {})) {
    out[key] = get(section, key, guildId);
  }
  return out;
}

// Remembers which messages hold the directory (swap for your DB if you prefer)
const FILE = path.join(process.cwd(), "data", "directory.json");
const load = () => {
  try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return {}; }
};
const save = (db) => {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(db, null, 2));
};

const DIRECTORY_SECTIONS = new Set(["directory", ...DIRECTORIES.map((d) => d.section)]);
const toColor = (v, fallback) => (/^#?[0-9a-f]{6}$/i.test(v ?? "") ? parseInt(v.replace("#", ""), 16) : fallback);

async function buildEmbeds(guildId) {
  const [general, ...sections] = await Promise.all([
    readSection(guildId, "directory"),
    ...DIRECTORIES.map((d) => readSection(guildId, d.section)),
  ]);

  const icons = {
    discord: general.discordEmoji || DEFAULT_ICONS.discord,
    roblox: general.robloxEmoji || DEFAULT_ICONS.roblox,
    link: general.linkEmoji || DEFAULT_ICONS.link,
  };
  const color = toColor(general.color, DEFAULT_COLOR);

  const embeds = DIRECTORIES.map((d, i) => {
    const cfg = sections[i] ?? {};
    const fields = [];

    for (const entry of d.entries) {
      const lines = entry.links
        .map((type) => {
          const url = cfg[fieldKey(entry.id, type)];
          const meta = LINK_TYPES[type];
          if (!url) return null;
          const icon = icons[meta.icon];
          return `${icon ? `${icon} ` : ""}[${meta.text}](${url})`;
        })
        .filter(Boolean);
      if (!lines.length) continue; // no links set = entry hidden

      const name = (cfg[fieldKey(entry.id, "name")] || entry.name).toUpperCase();
      fields.push({ name: `__${name}__`.slice(0, 256), value: lines.join("\n"), inline: true });
    }

    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle(general[`${d.id}Title`] || d.title)
      .setDescription(general[`${d.id}Desc`] || d.desc);
    if (fields.length) embed.addFields(fields);
    return embed;
  });

  embeds.push(
    new EmbedBuilder()
      .setColor(toColor(general.noteColor, DEFAULT_NOTE_COLOR))
      .setTitle(general.noteTitle || NOTE.title)
      .setDescription(general.noteText || NOTE.text),
  );

  return embeds;
}

async function deleteOld(guild) {
  const rec = load()[guild.id];
  if (!rec) return;
  const channel = await guild.channels.fetch(rec.channelId).catch(() => null);
  if (!channel?.isTextBased()) return;
  for (const id of rec.messageIds) await channel.messages.delete(id).catch(() => {});
}

/** Posts a fresh directory, replacing the old one if it exists. */
async function publishDirectory(guild) {
  const general = await readSection(guild.id, "directory");
  const channel = general.channelId ? await guild.channels.fetch(general.channelId).catch(() => null) : null;
  if (!channel?.isTextBased()) return { ok: false, reason: "no-channel" };

  await deleteOld(guild);

  const ids = [];
  for (const embed of await buildEmbeds(guild.id)) {
    const msg = await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
    ids.push(msg.id);
  }

  const db = load();
  db[guild.id] = { channelId: channel.id, messageIds: ids };
  save(db);
  return { ok: true, channel };
}

/** Edits the existing directory messages in place with the latest settings. */
async function refreshDirectory(guild) {
  const rec = load()[guild.id];
  if (!rec) return { ok: false, reason: "not-posted" };

  const general = await readSection(guild.id, "directory");

  // Channel setting changed: move the directory to the new channel
  if (general.channelId && general.channelId !== rec.channelId) return publishDirectory(guild);

  const channel = await guild.channels.fetch(rec.channelId).catch(() => null);
  if (!channel?.isTextBased()) return { ok: false, reason: "no-channel" };

  const embeds = await buildEmbeds(guild.id);
  if (embeds.length !== rec.messageIds.length) return publishDirectory(guild);

  try {
    for (let i = 0; i < embeds.length; i++) {
      const msg = await channel.messages.fetch(rec.messageIds[i]);
      await msg.edit({ embeds: [embeds[i]] });
    }
  } catch (err) {
    // 10008 = unknown message, 10003 = unknown channel: someone deleted it, so repost
    if (err.code === 10008 || err.code === 10003) return publishDirectory(guild);
    throw err;
  }
  return { ok: true, channel };
}

// Debounced so saving several settings in a row only edits the messages once
const timers = new Map();

/** Call this after ANY setting is saved. Only directory sections trigger a refresh. */
function onSettingChanged(guild, section) {
  if (!DIRECTORY_SECTIONS.has(section)) return;
  clearTimeout(timers.get(guild.id));
  timers.set(guild.id, setTimeout(() => {
    timers.delete(guild.id);
    refreshDirectory(guild).catch((err) => console.error("[directory] refresh failed:", err));
  }, 1500));
}

module.exports = { buildEmbeds, publishDirectory, refreshDirectory, onSettingChanged, DIRECTORY_SECTIONS };