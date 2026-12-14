// buttons/ban_appeal_check.js
const { MessageFlags } = require("discord.js");

const { authorize } = require("../utils/banAppeals");
const { getRestriction, apiErrorMessage } = require("../utils/robloxRestrictions");
const { banStatusCard } = require("../utils/banAppealUi");
const { notice, V2 } = require("../utils/ui");

module.exports = {
  customID: "ban_appeal_check", // handles ban_appeal_check:<appealId>

  async execute(interaction) {
    const appeal = await authorize(interaction);
    if (!appeal) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      const restriction = await getRestriction(appeal.robloxId);
      return interaction.editReply({ components: [banStatusCard({ appeal, restriction })], flags: V2 });
    } catch (error) {
      console.error("[BanAppeal] Check failed:", error);
      return interaction.editReply({ components: [notice("error", apiErrorMessage(error))], flags: V2 });
    }
  },
};