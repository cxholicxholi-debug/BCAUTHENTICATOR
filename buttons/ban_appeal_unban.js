// buttons/ban_appeal_unban.js
const BanAppeal = require("../schemas/banappeals");
const { authorize, claimAppeal, notifyAppellant } = require("../utils/banAppeals");
const { liftRestriction, apiErrorMessage } = require("../utils/robloxRestrictions");
const { reviewCard } = require("../utils/banAppealUi");
const { respond, notice, V2, EPHEMERAL_V2 } = require("../utils/ui");

const warn = (interaction, kind, message) =>
  interaction.followUp({ components: [notice(kind, message)], flags: EPHEMERAL_V2 }).catch(() => {});

module.exports = {
  customID: "ban_appeal_unban", // handles ban_appeal_unban:<appealId>

  async execute(interaction) {
    const appeal = await authorize(interaction);
    if (!appeal) return;

    if (appeal.status !== "pending") {
      return respond(interaction, "warn", `This appeal has already been ${appeal.status}.`);
    }

    // The Roblox call can take a moment, so acknowledge now and edit the card afterwards
    await interaction.deferUpdate();

    // Claim first so a double click or a second reviewer can't act on it too
    const claimed = await claimAppeal(appeal._id, "approved", interaction.user.id);
    if (!claimed) return warn(interaction, "warn", "Someone else already decided this appeal.");

    try {
      await liftRestriction(claimed.robloxId);
    } catch (error) {
      console.error("[BanAppeal] Unban failed:", error);

      // Nothing changed on Roblox, so put it back and let them retry
      await BanAppeal.updateOne(
        { _id: claimed._id, status: "approved" },
        { $set: { status: "pending", reviewedBy: null, reviewedAt: null } }
      ).catch((err) => console.error("[BanAppeal] Rollback failed:", err));

      return warn(interaction, "error", `${apiErrorMessage(error)}\nThe appeal is still pending, so you can try again.`);
    }

    // The ban is lifted from here on, so nothing below may undo it
    await interaction
      .editReply({ components: [reviewCard(claimed)], flags: V2, allowedMentions: { parse: [] } })
      .catch((err) => console.error("[BanAppeal] Card update failed:", err));

    const dmSent = await notifyAppellant(interaction.client, claimed, interaction.guild.name);
    if (!dmSent) warn(interaction, "warn", "**Unbanned.** I couldn't DM the player (their DMs are closed).");
  },
};