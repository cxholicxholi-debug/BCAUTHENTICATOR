const Ticket = require("../schemas/Ticket");
const { resolveType, isStaff, CLOSE_DELAY_MS } = require("../utils/ticketConfig");
const { respond, notice, V2 } = require("../utils/ui");
const { section } = require("../utils/settings");
const { buildTranscript } = require("../utils/transcript");
const { ticketCard, closedCard } = require("../utils/ticketUI");

module.exports = {
  customID: "ticket_close_confirm",

  async execute(interaction) {
    const { channel, user, member } = interaction;

    const fail = (msg) =>
      interaction.update({ components: [notice("error", msg)], flags: V2 });

    try {
      const open = await Ticket.findOne({ channelID: channel.id, status: "open" });
      if (!open) return fail("This ticket is already closed.");

      const type = resolveType(open.type);
      if (open.userID !== user.id && !isStaff(member, type)) {
        return fail("Only the ticket owner or staff can close this ticket.");
      }

      // Atomic: a double confirm can't close it twice
      const ticket = await Ticket.findOneAndUpdate(
        { _id: open._id, status: "open" },
        { status: "closed", closedBy: user.id, closedAt: new Date() },
        { new: true }
      );
      if (!ticket) return fail("This ticket is already closed.");

      // Lock the original card (buttons disabled, status updated)
      if (ticket.messageID) {
        const card = await channel.messages.fetch(ticket.messageID).catch(() => null);
        await card
          ?.edit({
            components: [
              ticketCard({
                type,
                userId: ticket.userID,
                createdAt: ticket.createdAt,
                claimedBy: ticket.claimedBy,
                closedBy: user.id,
              }),
            ],
            flags: V2,
            allowedMentions: { parse: [] },
          })
          .catch(() => {});
      }

      // Save a transcript before the channel disappears (Settings > Tickets > Transcript channel)
      const logChannelId = section("tickets").logChannelId;
      if (logChannelId) {
        try {
          const logChannel = await interaction.client.channels.fetch(logChannelId).catch(() => null);
          if (logChannel?.isSendable()) {
            const { file, count } = await buildTranscript(channel);
            await logChannel.send({
              content:
                `🎫 **${type?.label ?? "Ticket"}** closed by <@${user.id}>\n` +
                `Opened by <@${ticket.userID}> (\`${ticket.userID}\`)` +
                (ticket.claimedBy ? ` · Claimed by <@${ticket.claimedBy}>` : "") +
                ` · ${count} message${count === 1 ? "" : "s"}`,
              files: [file],
              allowedMentions: { parse: [] },
            });
          }
        } catch (error) {
          console.error("[TICKETS] Transcript failed:", error.message);
        }
      }

      const deleteAt = Date.now() + CLOSE_DELAY_MS;

      await channel.send({
        components: [closedCard({ closedBy: user.id, deleteAt })],
        flags: V2,
        allowedMentions: { parse: [] },
      });

      await interaction.update({
        components: [notice("success", "Ticket closed.")],
        flags: V2,
      });

      // `channel` is captured before the timeout so it survives the delay
      setTimeout(() => {
        channel
          .delete(`Ticket closed by ${user.username}`)
          .catch((err) => console.error("Failed to delete ticket channel:", err.message));
      }, CLOSE_DELAY_MS);
    } catch (err) {
      console.error("Error closing ticket:", err);
      return respond(interaction, "error", "Failed to close this ticket.");
    }
  },
};