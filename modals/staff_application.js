const { MessageFlags } = require("discord.js");

const StaffApplication = require("../schemas/staffapplications");
const { steps, questions, normalizeAnswers, nextIncompleteStep, readAnswers, DRAFT_TTL_MS } = require("../utils/staffApplications");
const { progressCard, reviewCard } = require("../utils/staffApplicationUi");
const { respond, V2, EPHEMERAL_V2 } = require("../utils/ui");

module.exports = {
  customID: "staff_application_modal",

  async execute(interaction) {
    const stepIndex = Number(interaction.customId.split(":")[1]);
    if (!steps[stepIndex]) return respond(interaction, "error", "Unknown section.");

    try {
      const $set = { expiresAt: new Date(Date.now() + DRAFT_TTL_MS) };
      for (const [id, value] of Object.entries(readAnswers(interaction.fields, stepIndex))) {
        $set[`answers.${id}`] = value;
      }

      const draft = await StaffApplication.findOneAndUpdate(
        { guildId: interaction.guildId, userId: interaction.user.id, status: "draft" },
        { $set },
        { new: true }
      );

      if (!draft) return respond(interaction, "warn", "Your draft expired. Press **Apply for Staff** to start again.");

      const answers = normalizeAnswers(draft.answers);
      const next = nextIncompleteStep(answers);
      const card =
        next === -1 ? reviewCard({ steps, questions, answers }) : progressCard({ steps, answers, next });

      // From our own ephemeral message: edit it in place. From the public panel: never touch it, reply instead.
      const fromEphemeral =
        interaction.isFromMessage() && interaction.message.flags.has(MessageFlags.Ephemeral);

      return fromEphemeral
        ? interaction.update({ components: [card], flags: V2 })
        : interaction.reply({ components: [card], flags: EPHEMERAL_V2 });
    } catch (error) {
      console.error("Staff application save error:", error);
      return respond(interaction, "error", "I couldn't save that section. Please try again.").catch(() => {});
    }
  },
};