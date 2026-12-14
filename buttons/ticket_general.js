const { openTicket } = require("../utils/ticketCreate");

module.exports = {
  customID: "ticket_general",
  execute: async (interaction) => openTicket(interaction, "general"),
};