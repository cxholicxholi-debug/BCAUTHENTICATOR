const { openTicket } = require("../utils/ticketCreate");

module.exports = {
  customID: "ticket_IA",
  execute: async (interaction) => openTicket(interaction, "ia"),
};