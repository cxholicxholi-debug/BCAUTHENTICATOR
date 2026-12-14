const TicketPanel = require("../schemas/ticketPanels");
const { ticketPanel } = require("./ticketUI");
const { V2 } = require("./ui");

/**
 * Edits every ticket panel the bot has posted so it matches the current ticket options.
 * Panels whose message was deleted are forgotten. Returns { updated, total }.
 */
async function refreshPanels(client, guild) {
  const panels = await TicketPanel.find({ guildId: guild.id });
  let updated = 0;

  for (const panel of panels) {
    const channel = await client.channels.fetch(panel.channelId).catch(() => null);
    const message = channel ? await channel.messages.fetch(panel.messageId).catch(() => null) : null;

    if (!message) {
      await TicketPanel.deleteOne({ _id: panel._id }).catch(() => {});
      continue;
    }

    await message
      .edit({ components: [ticketPanel(guild)], flags: V2, allowedMentions: { parse: [] } })
      .then(() => updated++, (error) => console.error("[TICKETS] Couldn't update a panel:", error.message));
  }

  return { updated, total: panels.length };
}

/** Remembers a panel message so refreshPanels can find it later. */
const trackPanel = (guildId, channelId, messageId) =>
  TicketPanel.updateOne({ guildId, messageId }, { $setOnInsert: { channelId } }, { upsert: true }).catch((error) =>
    console.error("[TICKETS] Couldn't remember the panel:", error.message)
  );

module.exports = { refreshPanels, trackPanel };
