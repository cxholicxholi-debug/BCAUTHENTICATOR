const Suggestion = require("../schemas/suggestion");
const { notice, V2 } = require("../utils/ui");

module.exports = {
  customID: "suggestion_cancel",

  async execute(interaction) {
    const result = await Suggestion.deleteOne({
      guildId: interaction.guildId,
      userId: interaction.user.id,
      status: "draft",
    });

    // The form message itself becomes the confirmation, so stale buttons disappear
    return interaction.update({
      components: [
        result.deletedCount
          ? notice("info", "Your suggestion form has been cancelled. Nothing was submitted.")
          : notice("warn", "This suggestion form is no longer active."),
      ],
      flags: V2,
    });
  },
};