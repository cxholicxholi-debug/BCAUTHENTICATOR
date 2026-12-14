const Ticket = require("../schemas/Ticket");
const { resolveType, isStaff } = require("../utils/ticketConfig");
const { respond, notice, V2 } = require("../utils/ui");
const { ticketCard, claimedCard } = require("../utils/ticketUI");

module.exports = {
  customID: "ticket_claim",

  async execute(interaction) {
    const { channel, user, member } = interaction;

    try {
      const ticket = await Ticket.findOne({ channelID: channel.id, status: "open" });
      if (!ticket) return respond(interaction, "error", "This isn't an open ticket.");

      const type = resolveType(ticket.type);

      if (!isStaff(member, type)) {
        return respond(interaction, "error", "You don't have permission to claim tickets.");
      }
      if (ticket.userID === user.id) {
        return respond(interaction, "error", "You can't claim your own ticket.");
      }
      if (ticket.claimedBy) {
        return respond(interaction, "warn", `Already claimed by <@${ticket.claimedBy}>.`);
      }

      // Atomic claim: if two staff click at once, only one wins
      const claimed = await Ticket.findOneAndUpdate(
        { _id: ticket._id, claimedBy: null },
        { claimedBy: user.id },
        { new: true }
      );
      if (!claimed) return respond(interaction, "warn", "Someone else just claimed this ticket.");

      // Staff role can still read, only the claimer can talk
      await channel.permissionOverwrites.edit(type.roleId, {
        ViewChannel: true,
        SendMessages: false,
      });
      await channel.permissionOverwrites.edit(user.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
        AttachFiles: true,
      });

      // Re-render the card in place with the new state
      await interaction.update({
        components: [
          ticketCard({
            type,
            userId: ticket.userID,
            createdAt: ticket.createdAt,
            claimedBy: user.id,
          }),
        ],
        flags: V2,
        allowedMentions: { parse: [] },
      });

      await channel
        .send({
          components: [claimedCard({ ownerId: ticket.userID, claimerId: user.id })],
          flags: V2,
          allowedMentions: { users: [ticket.userID] },
        })
        .catch(() => {});
    } catch (err) {
      console.error("Error claiming ticket:", err);
      return respond(interaction, "error", "Failed to claim this ticket.");
    }
  },
};