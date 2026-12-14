const { PermissionsBitField } = require("discord.js");
const { section } = require("../utils/settings");
const mongoose = require("mongoose");

const Suggestion = require("../schemas/suggestion");
const { reviewCard, decisionCard } = require("../utils/suggestionUI");
const { respond, V2 } = require("../utils/ui");

const ACTIONS = {
  suggestion_approve: "approved",
  suggestion_deny: "denied",
};

module.exports = {
  customID: "suggestion_decision",

  async execute(interaction, client) {
    if (!interaction.inGuild()) {
      return respond(interaction, "error", "This action can only be used in the server.");
    }

    const roleIds = section("suggestions", interaction.guildId).reviewRoleIds || [];
    const hasReviewRole = roleIds.some((id) => interaction.member.roles?.cache?.has(id));
    const isAdmin = interaction.memberPermissions?.has(PermissionsBitField.Flags.Administrator);

    if (!hasReviewRole && !isAdmin) {
      return respond(interaction, "error", "You do not have permission to review suggestions.");
    }

    const [action, suggestionId] = interaction.customId.split(":");
    const status = ACTIONS[action];

    if (!status || !mongoose.isValidObjectId(suggestionId)) {
      return respond(interaction, "error", "Invalid suggestion action.");
    }

    try {
      // Atomic: if two reviewers click at once, only one decision lands
      const suggestion = await Suggestion.findOneAndUpdate(
        { _id: suggestionId, guildId: interaction.guildId, status: "pending" },
        { status, reviewedBy: interaction.user.id, reviewedAt: new Date() },
        { new: true }
      );

      if (!suggestion) {
        const existing = await Suggestion.findOne({ _id: suggestionId, guildId: interaction.guildId });
        return existing
          ? respond(interaction, "warn", `This suggestion has already been ${existing.status}.`)
          : respond(interaction, "error", "That suggestion could not be found.");
      }

      const payload = (withImage) => ({
        components: [reviewCard(suggestion, { withImage })],
        flags: V2,
        allowedMentions: { parse: [] },
      });

      // Re-render the card in place: new color, status, reviewer, buttons gone
      await interaction.update(payload(true)).catch(() => interaction.update(payload(false)));

      const submitter = await client.users.fetch(suggestion.userId).catch(() => null);
      await submitter?.send({ components: [decisionCard(status)], flags: V2 }).catch(() => {});
    } catch (error) {
      console.error("Suggestion decision error:", error);
      return respond(interaction, "error", "An error occurred while updating this suggestion.");
    }
  },
};