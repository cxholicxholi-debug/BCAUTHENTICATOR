const { openTicket } = require("../utils/ticketCreate");

module.exports = {
  customID: "ticket_dev",
  execute: async (interaction) => openTicket(interaction, "dev"),
};