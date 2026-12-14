const { section } = require("../utils/settings");
const Suggestion = require("../schemas/suggestion");
const forms = require("../utils/suggestionForm");
const { respond, EPHEMERAL_V2 } = require("../utils/ui");

module.exports = {
  customID: "suggestion_start",

  async execute(interaction, client) {
    if (!interaction.inGuild()) {
      return respond(interaction, "error", "Please start a suggestion from the server panel.");
    }

    // Fail now instead of after someone has filled in the whole form
    if (!section("suggestions", interaction.guildId).reviewChannelId) {
      return respond(interaction, "error", "Suggestions aren't configured yet. Please contact an administrator.");
    }

    const filter = { guildId: interaction.guildId, userId: interaction.user.id, status: "draft" };
    const draft = await Suggestion.findOne(filter);

    // Came back to an unfinished suggestion: show where they were instead of a blank form
    if (draft && draft.stepsDone.length) {
      await Suggestion.updateOne(filter, { $set: { expiresAt: new Date(Date.now() + forms.DRAFT_TTL_MS) } });
      return interaction.reply({ components: [forms.renderDraft(draft)], flags: EPHEMERAL_V2 });
    }

    // Fresh start: straight into the popup. The draft is created when it's submitted.
    return interaction.showModal(forms.buildModal(0, forms.normalizeAnswers(draft)));
  },
};