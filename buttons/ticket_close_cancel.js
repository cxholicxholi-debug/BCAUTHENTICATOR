const { notice, V2 } = require("../utils/ui");

module.exports = {
  customID: "ticket_close_cancel",

  async execute(interaction) {
    return interaction.update({
      components: [notice("info", "Cancelled. The ticket stays open.")],
      flags: V2,
    });
  },
};