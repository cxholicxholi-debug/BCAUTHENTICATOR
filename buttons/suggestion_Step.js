const Suggestion = require("../schemas/suggestion");
const forms = require("../utils/suggestionForm");
const { respond } = require("../utils/ui");

module.exports = {
  customID: "suggestion_step",

  async execute(interaction) {
    const stepIndex = Number(interaction.customId.split(":")[1]);
    if (!forms.steps[stepIndex]) return respond(interaction, "error", "Unknown section.");

    const draft = await Suggestion.findOne({
      guildId: interaction.guildId,
      userId: interaction.user.id,
      status: "draft",
    });

    if (!draft) {
      return respond(interaction, "warn", "Your draft expired. Press **Submit a Suggestion** on the panel to start again.");
    }

    return interaction.showModal(forms.buildModal(stepIndex, forms.normalizeAnswers(draft)));
  },
};