const StaffApplication = require("../schemas/staffapplications");
const { section } = require("../utils/settings");
const Settings = require("../schemas/staffapplicationssettings");

const { nextIncompleteStep, normalizeAnswers, postApplicationForReview, DRAFT_TTL_MS } = require("../utils/staffApplications");
const { notice, V2 } = require("../utils/ui");

const reply = (interaction, kind, message) =>
  interaction.editReply({ components: [notice(kind, message)], flags: V2 });

module.exports = {
  customID: "staff_application_submit",

  async execute(interaction) {
    await interaction.deferUpdate();

    const { guildId } = interaction;
    const userId = interaction.user.id;

    const settings = await Settings.findOne({ guildId });
    if (settings?.enabled === false) return reply(interaction, "info", "Staff applications were just closed.");

    const channel = await interaction.guild.channels.fetch(section("staffApplications", interaction.guildId).reviewChannelId).catch(() => null);
    if (!channel?.isTextBased()) {
      console.error("staffApplications.reviewChannelId is missing or invalid (set it in /settings)");
      return reply(interaction, "error", "The review channel isn't set up. Please tell an administrator.");
    }

    const draft = await StaffApplication.findOne({ guildId, userId, status: "draft" });
    if (!draft) return reply(interaction, "warn", "There's no draft to submit. It may already be sent or expired.");
    if (nextIncompleteStep(normalizeAnswers(draft.answers)) !== -1) {
      return reply(interaction, "warn", "Some sections are still empty. Press **Apply for Staff** to finish them.");
    }

    // Atomic draft -> pending. A double click can only win once.
    const app = await StaffApplication.findOneAndUpdate(
      { _id: draft._id, status: "draft" },
      { $set: { status: "pending", submittedAt: new Date() }, $unset: { expiresAt: 1 } },
      { new: true }
    );
    if (!app) return reply(interaction, "warn", "This application was already submitted.");

    try {
      const message = await postApplicationForReview(channel, app, interaction.user);
      await StaffApplication.updateOne({ _id: app._id }, { reviewChannelId: channel.id, reviewMessageId: message.id });

      // Private discussion space for reviewers (silently skipped without permission)
      await message
        .startThread({ name: `Application · ${interaction.user.username}`.slice(0, 100), autoArchiveDuration: 1440 })
        .catch(() => {});

      return reply(interaction, "success", "**Application submitted!** Staff will review it soon, and you'll get a DM with the result.");
    } catch (error) {
      console.error("Staff application submit error:", error);

      // Nothing reached staff, so turn it back into a draft the applicant can resubmit
      await StaffApplication.updateOne(
        { _id: app._id, status: "pending" },
        { $set: { status: "draft", expiresAt: new Date(Date.now() + DRAFT_TTL_MS) }, $unset: { submittedAt: 1 } }
      ).catch(() => {});

      return reply(interaction, "error", "I couldn't send your application to staff. Your answers are saved, so you can press Apply and submit again.");
    }
  },
};