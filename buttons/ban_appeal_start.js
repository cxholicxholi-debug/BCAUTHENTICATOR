// buttons/ban_appeal_start.js
const BanAppeal = require("../schemas/banappeals");
const { cfg, buildAppealModal, DRAFT_TTL_MS } = require("../utils/banAppeals");
const { respond } = require("../utils/ui");

module.exports = {
  customID: "ban_appeal_start",

  async execute(interaction) {
    if (!interaction.inGuild()) return respond(interaction, "error", "Please start your appeal from the server panel.");

    const { guildId } = interaction;
    const userId = interaction.user.id;
    const cooldownMs = (cfg().cooldownDays ?? 7) * 86_400_000;

    try {
      // showModal must be the first response (3s), so everything is checked in parallel
      const [pending, recentDenial] = await Promise.all([
        BanAppeal.findOne({ guildId, userId, status: "pending" }),
        cooldownMs
          ? BanAppeal.findOne({ guildId, userId, status: "denied", reviewedAt: { $gt: new Date(Date.now() - cooldownMs) } }).sort({ reviewedAt: -1 })
          : null,
      ]);

      if (pending) return respond(interaction, "warn", "You already have an appeal waiting for review.");

      if (recentDenial) {
        const retry = Math.floor((recentDenial.reviewedAt.getTime() + cooldownMs) / 1000);
        return respond(interaction, "info", `Your last appeal was denied. You can appeal again <t:${retry}:R>.`);
      }

      // Resume the saved draft (if a previous attempt failed a check) so nothing they typed is lost
      const draft = await BanAppeal.findOneAndUpdate(
        { guildId, userId, status: "draft" },
        { $set: { expiresAt: new Date(Date.now() + DRAFT_TTL_MS) }, $setOnInsert: { answers: {} } },
        { upsert: true, new: true }
      );

      const saved = draft.answers?.toObject?.() ?? draft.answers ?? {};
      return interaction.showModal(buildAppealModal(saved));
    } catch (error) {
      console.error("Ban appeal start error:", error);
      return respond(interaction, "error", "Something went wrong starting your appeal.").catch(() => {});
    }
  },
};