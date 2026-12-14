// modals/gameban_modal.js
const { MessageFlags } = require("discord.js");

const GameBanRequest = require("../schemas/gamebanrequests");
const {
  steps, isStaff, normalizeAnswers, nextIncompleteStep, readAnswers, validateAnswers, DRAFT_TTL_MS,
} = require("../utils/gamebanSystem");
const { progressCard, reviewCard } = require("../utils/gamebanUi");
const { respond, notice, V2, EPHEMERAL_V2 } = require("../utils/ui");

module.exports = {
  customID: "gameban_modal",

  async execute(interaction) {
    const stepIndex = Number(interaction.customId.split(":")[1]);
    if (!steps[stepIndex]) return respond(interaction, "error", "Unknown section.");
    if (!isStaff(interaction.member)) return respond(interaction, "error", "You do not have permission to submit game bans.");

    try {
      const { valid, invalid, errors } = validateAnswers(stepIndex, readAnswers(interaction.fields, stepIndex));

      const $set = { expiresAt: new Date(Date.now() + DRAFT_TTL_MS) };
      for (const [id, value] of Object.entries(valid)) $set[`answers.${id}`] = value;

      const update = { $set };
      if (invalid.length) update.$unset = Object.fromEntries(invalid.map((id) => [`answers.${id}`, 1]));

      const draft = await GameBanRequest.findOneAndUpdate(
        { guildId: interaction.guildId, userId: interaction.user.id, status: "draft" },
        update,
        { new: true }
      );

      if (!draft) return respond(interaction, "warn", "Your request expired. Press **Start Game Ban** on the panel to begin again.");

      const answers = normalizeAnswers(draft.answers);
      const next = nextIncompleteStep(answers);
      const card = next === -1 ? reviewCard({ steps, answers }) : progressCard({ steps, answers, next });
      const components = errors.length ? [notice("warn", errors.join("\n")), card] : [card];

      const fromEphemeral = interaction.isFromMessage() && interaction.message.flags.has(MessageFlags.Ephemeral);

      return fromEphemeral
        ? interaction.update({ components, flags: V2 })
        : interaction.reply({ components, flags: EPHEMERAL_V2 });
    } catch (error) {
      console.error("Game ban save error:", error);
      return respond(interaction, "error", "I couldn't save that section. Please try again.").catch(() => {});
    }
  },
};