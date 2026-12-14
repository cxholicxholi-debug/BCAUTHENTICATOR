// modals/ban_appeal_denymodal.js
const { authorize, claimAppeal, notifyAppellant } = require("../utils/banAppeals");
const { reviewCard } = require("../utils/banAppealUi");
const { respond, notice, V2, EPHEMERAL_V2 } = require("../utils/ui");

module.exports = {
  customID: "ban_appeal_denymodal", // handles ban_appeal_denymodal:<appealId>

  async execute(interaction) {
    const appeal = await authorize(interaction);
    if (!appeal) return;

    const note = interaction.fields.getTextInputValue("note").trim() || null;

    const claimed = await claimAppeal(appeal._id, "denied", interaction.user.id, note);
    if (!claimed) return respond(interaction, "warn", `This appeal has already been ${appeal.status === "pending" ? "decided" : appeal.status}.`);

    // The modal was opened from the review card, so this edits that card in place and removes the buttons
    await interaction.update({ components: [reviewCard(claimed)], flags: V2, allowedMentions: { parse: [] } });

    const dmSent = await notifyAppellant(interaction.client, claimed, interaction.guild.name);
    if (!dmSent) {
      await interaction
        .followUp({ components: [notice("warn", "**Denied.** I couldn't DM the player (their DMs are closed).")], flags: EPHEMERAL_V2 })
        .catch(() => {});
    }
  },
};