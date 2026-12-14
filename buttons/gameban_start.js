const GameBanRequest = require("../schemas/gamebanrequests");
const {
  steps, cfg, isStaff, normalizeAnswers, nextIncompleteStep, buildModal, DRAFT_TTL_MS,
} = require("../utils/gamebanSystem");
const { reviewCard } = require("../utils/gamebanUi");
const { respond, EPHEMERAL_V2 } = require("../utils/ui");

module.exports = {
  customID: "gameban_start",

  async execute(interaction) {
    if (!interaction.inGuild()) {
      return respond(interaction, "error", "Start this request from the server panel.");
    }

    const { guildId } = interaction;
    const userId = interaction.user.id;

    try {
      if (!isStaff(interaction.member)) {
        return respond(interaction, "error", "You do not have permission to submit game bans.");
      }

      // Create the draft, or resume the existing one (unique index guarantees a single draft)
      const draft = await GameBanRequest.findOneAndUpdate(
        { guildId, userId, status: "draft" },
        { $set: { expiresAt: new Date(Date.now() + DRAFT_TTL_MS) }, $setOnInsert: { answers: {} } },
        { upsert: true, new: true }
      );

      const answers = normalizeAnswers(draft.answers);
      const next = nextIncompleteStep(answers);

      if (next === -1) {
        return interaction.reply({ components: [reviewCard({ steps, answers })], flags: EPHEMERAL_V2 });
      }

      return interaction.showModal(buildModal(next, answers));
    } catch (error) {
      console.error("Game ban start error:", error);
      return respond(interaction, "error", "Something went wrong starting your request. Please try again.").catch(() => {});
    }
  },
};