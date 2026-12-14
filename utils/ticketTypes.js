const { ButtonStyle } = require("discord.js");

const TicketType = require("../schemas/ticketTypes");

const STYLES = { primary: ButtonStyle.Primary, secondary: ButtonStyle.Secondary, success: ButtonStyle.Success, danger: ButtonStyle.Danger };

// Names the built-in options already use, so a custom one can never take their place
const RESERVED = new Set(["dev", "general", "ia", "appeal"]);

const cache = new Map(); // `${guildId}:${key}` -> ticket type

/** DB document -> the same shape the built-in ticket types in ticketConfig.js have. */
function toType(doc) {
  return {
    key: doc.key,
    guildId: doc.guildId,
    customId: `ticket_open:${doc.key}`,
    label: doc.label,
    description: doc.description,
    emoji: doc.emoji || "🎫",
    prefix: doc.key.slice(0, 12).replace(/-+$/, ""), // a cut-off name must not leave a trailing hyphen in the channel name
    buttonStyle: STYLES[doc.style] ?? ButtonStyle.Primary,
    style: doc.style,
    color: doc.color ?? 0x5865f2,
    roleId: doc.roleId,
    categoryId: doc.categoryId || undefined, // not set = created without a category instead of failing
    requireVerified: doc.requireVerified !== false,
    deleted: Boolean(doc.deleted),
    custom: true,
    createdAt: doc.createdAt,
  };
}

const remember = (doc) => {
  const type = toType(doc);
  cache.set(`${type.guildId}:${type.key}`, type);
  return type;
};

/** Call once after the database connects. */
async function init() {
  const docs = await TicketType.find().lean();
  for (const doc of docs) remember(doc);
  console.info(`[TICKETS] Loaded ${docs.filter((d) => !d.deleted).length} custom ticket option(s).`);
}

/** "Partnership & Media!" -> "partnership-media" */
const slugify = (name) =>
  String(name).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 20).replace(/-+$/g, "");

/** Options people can open in a server, oldest first. */
const active = (guildId) =>
  [...cache.values()].filter((t) => t.guildId === guildId && !t.deleted).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

/** Finds a custom option by key. Deleted ones are only returned when asked for, so old tickets can still be handled. */
function find(key, { includeDeleted = false, guildId } = {}) {
  for (const t of cache.values()) {
    if (t.key === key && (!guildId || t.guildId === guildId) && (includeDeleted || !t.deleted)) return t;
  }
  return null;
}

/** Creates an option, or brings back a deleted one with the same name. */
async function create(guildId, data) {
  const doc = await TicketType.findOneAndUpdate(
    { guildId, key: data.key },
    { $set: { ...data, guildId, deleted: false } },
    { upsert: true, new: true }
  );
  return remember(doc);
}

async function update(guildId, key, patch) {
  const doc = await TicketType.findOneAndUpdate({ guildId, key, deleted: false }, { $set: patch }, { new: true });
  return doc ? remember(doc) : null;
}

async function remove(guildId, key) {
  const doc = await TicketType.findOneAndUpdate({ guildId, key, deleted: false }, { $set: { deleted: true } }, { new: true });
  return doc ? remember(doc) : null;
}

module.exports = { STYLES, RESERVED, init, slugify, active, find, create, update, remove };
