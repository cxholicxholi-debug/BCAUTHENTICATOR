// ticket_open:<key> opens a ticket option created with /ticket-option
const { openTicket } = require("../utils/ticketCreate");
const { getType } = require("../utils/ticketConfig");
const { respond } = require("../utils/ui");

module.exports = {
  customID: "ticket_open",

  async execute(interaction) {
    const key = interaction.customId.split(":")[1];
    const type = getType(key, interaction.guildId);

    // A panel posted before the option was deleted still has its button
    if (!type?.custom) {
      return respond(interaction, "warn", "That ticket option is no longer available. Ask staff to update the ticket panel.");
    }

    return openTicket(interaction, key);
  },
};