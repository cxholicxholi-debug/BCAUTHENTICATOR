const Ticket = require("../schemas/Ticket");
const { resolveType, isStaff, CLOSE_DELAY_MS } = require("../utils/ticketConfig");
const { respond, EPHEMERAL_V2 } = require("../utils/ui");
const { closeConfirm } = require("../utils/ticketUI");

module.exports = {
  customID: "ticket_close",

  async execute(interaction) {
    const { channel, user, member } = interaction;

    const ticket = await Ticket.findOne({ channelID: channel.id, status: "open" });
    if (!ticket) return respond(interaction, "error", "This isn't an open ticket.");

    const type = resolveType(ticket.type);
    if (ticket.userID !== user.id && !isStaff(member, type)) {
      return respond(interaction, "error", "Only the ticket owner or staff can close this ticket.");
    }

    return interaction.reply({
      components: [closeConfirm(CLOSE_DELAY_MS / 1000)],
      flags: EPHEMERAL_V2,
    });
  },
};