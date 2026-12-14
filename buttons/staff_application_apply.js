const StaffApplication = require("../schemas/staffapplications");
const { section } = require("../utils/settings");
const Settings = require("../schemas/staffapplicationssettings");

const { steps, questions, normalizeAnswers, nextIncompleteStep, buildModal, DRAFT_TTL_MS } = require("../utils/staffApplications");
const { reviewCard } = require("../utils/staffApplicationUi");
const { respond, EPHEMERAL_V2 } = require("../utils/ui");

module.exports = {
  customID: "staff_application_apply",

  async execute(interaction) {
    if (!interaction.inGuild()) {
      return respond(interaction, "error", "Please start your application from the server panel.");
    }

    const cfg = section("staffApplications", interaction.guildId);
    const { guildId } = interaction;
    const userId = interaction.user.id;
    const cooldownMs = (cfg.cooldownDays ?? 7) * 86_400_000;

    try {
      // showModal must be the first response (3s), so everything is checked in parallel
      const [settings, pending, recentDenial] = await Promise.all([
        Settings.findOne({ guildId }),
        StaffApplication.findOne({ guildId, userId, status: "pending" }),
        cooldownMs
          ? StaffApplication.findOne({
              guildId,
              userId,
              status: "denied",
              reviewedAt: { $gt: new Date(Date.now() - cooldownMs) },
            }).sort({ reviewedAt: -1 })
          : null,
      ]);

      if (settings?.enabled === false) {
        return respond(interaction, "info", "Staff applications are currently closed. Check back later!");
      }
      if (pending) {
        return respond(interaction, "warn", "You already have an application waiting for review.");
      }
      if (recentDenial) {
        const retry = Math.floor((recentDenial.reviewedAt.getTime() + cooldownMs) / 1000);
        return respond(interaction, "info", `Your last application was denied. You can apply again <t:${retry}:R>.`);
      }

      // Create the draft, or resume the existing one (unique index guarantees a single draft)
      const draft = await StaffApplication.findOneAndUpdate(
        { guildId, userId, status: "draft" },
        { $set: { expiresAt: new Date(Date.now() + DRAFT_TTL_MS) }, $setOnInsert: { answers: {} } },
        { upsert: true, new: true }
      );

      const answers = normalizeAnswers(draft.answers);
      const next = nextIncompleteStep(answers);

      if (next === -1) {
        return interaction.reply({
          components: [reviewCard({ steps, questions, answers })],
          flags: EPHEMERAL_V2,
        });
      }

      return interaction.showModal(buildModal(next, answers));
    } catch (error) {
      console.error("Staff application start error:", error);
      return respond(interaction, "error", "Something went wrong while starting your application.").catch(() => {});
    }
  },
};