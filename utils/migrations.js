// One-time database fixes for multi-server support. Safe to run on every start.
const Ticket = require("../schemas/Ticket");

// Same JSON no matter what order the keys are in
const stable = (value) =>
  JSON.stringify(value ?? null, (_, v) =>
    v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v
  );

const indexName = (fields, options) => options?.name ?? Object.entries(fields).map(([key, dir]) => `${key}_${dir}`).join("_");

async function runMigrations() {
  const existing = await Ticket.collection.indexes().catch(() => []); // empty list if the collection doesn't exist yet
  const byName = new Map(existing.map((index) => [index.name, index]));

  // Old rule: one open ticket per user and type for the whole bot. New rule is per server.
  if (byName.has("userID_1_type_1")) await Ticket.collection.dropIndex("userID_1_type_1").catch(() => {});

  for (const [fields, options] of Ticket.schema.indexes()) {
    const name = indexName(fields, options);
    const current = byName.get(name);

    // An older version of the same index (for example one that counts incomplete records) gets replaced
    if (current && stable(current.partialFilterExpression) !== stable(options.partialFilterExpression)) {
      await Ticket.collection.dropIndex(name).catch(() => {});
    }

    // Built one at a time, so a problem with one index never stops the others
    try {
      await Ticket.collection.createIndex(fields, options);
    } catch (error) {
      console.warn(`[MIGRATE] Could not build ticket index ${JSON.stringify(fields)}: ${error.message}`);
    }
  }
}

/** Tickets from before multi-server support get their server filled in from their channel. */
async function backfillTicketGuilds(client) {
  const old = await Ticket.find({ guildId: null, status: "open", channelID: { $type: "string" } });
  for (const ticket of old) {
    const channel = await client.channels.fetch(ticket.channelID).catch(() => null);
    if (channel?.guildId) await Ticket.updateOne({ _id: ticket._id }, { $set: { guildId: channel.guildId } });
  }
}

module.exports = { runMigrations, backfillTicketGuilds };