const { MessageFlags } = require("discord.js");

const BugReport = require("../schemas/BugReporttemp");
const forms = require("../utils/bugReportForm-temp");
const { respond, notice, V2, EPHEMERAL_V2 } = require("../utils/ui");

module.exports = {
  customID: "bugreport_modal",

  async execute(interaction) {
    const stepIndex = Number(interaction.customId.split(":")[1]);
    if (!forms.steps[stepIndex]) return respond(interaction, "error", "Unknown section.");

    try {
      const answers = forms.readAnswers(interaction.fields, stepIndex);
      const problems = forms.validate(stepIndex, answers);

      // What they typed is always saved. The section only counts as done when it passes.
      const filter = { guildId: interaction.guildId, userId: interaction.user.id, status: "draft" };
      const update = {
        $set: { ...answers, expiresAt: new Date(Date.now() + forms.DRAFT_TTL_MS) },
        [problems.length ? "$pull" : "$addToSet"]: { stepsDone: stepIndex },
      };

      // Upsert: the first saved section creates the draft
      let draft;
      try {
        draft = await BugReport.findOneAndUpdate(filter, update, { new: true, upsert: true });
      } catch (err) {
        if (err?.code !== 11000) throw err;
        // Two sections submitted at the same moment both tried to create the draft
        draft = await BugReport.findOneAndUpdate(filter, update, { new: true });
      }

      const components = [];
      if (problems.length) components.push(notice("warn", problems.join("\n")));
      components.push(forms.renderDraft(draft));

      // From our own ephemeral message: edit it in place. From the public panel: reply instead.
      const fromEphemeral =
        interaction.isFromMessage() && interaction.message.flags.has(MessageFlags.Ephemeral);

      return fromEphemeral
        ? interaction.update({ components, flags: V2 })
        : interaction.reply({ components, flags: EPHEMERAL_V2 });
    } catch (error) {
      console.error("Bug report save error:", error);
      return respond(interaction, "error", "I couldn't save that section. Please try again.").catch(() => {});
    }
  },
};