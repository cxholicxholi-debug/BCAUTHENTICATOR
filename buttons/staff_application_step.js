const { openStep } = require("../utils/staffApplications");

module.exports = {
  customID: "staff_application_step",

  async execute(interaction) {
    const raw = interaction.isStringSelectMenu() ? interaction.values[0] : interaction.customId.split(":")[1];
    return openStep(interaction, Number(raw));
  },
};