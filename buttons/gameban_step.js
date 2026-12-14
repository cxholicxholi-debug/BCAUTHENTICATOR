const { openStep } = require("../utils/gamebanSystem");

module.exports = {
  customID: "gameban_step",

  async execute(interaction) {
    return openStep(interaction, Number(interaction.customId.split(":")[1]));
  },
};