const BugReport = require("../schemas/BugReporttemp");
const { section } = require("../utils/settings");
const forms = require("../utils/bugReportForm-temp");
const { reviewCard, imageGallery } = require("../utils/bugReportUi");
const { notice, V2 } = require("../utils/ui");

module.exports = {
  customID: "bugreport_submit",

  async execute(interaction, client) {
    const filter = { guildId: interaction.guildId, userId: interaction.user.id, status: "draft" };
    const draft = await BugReport.findOne(filter);

    if (!draft) {
      return interaction.update({
        components: [notice("error", "This form is no longer active. Press **Report a Bug** on the panel to start again.")],
        flags: V2,
      });
    }

    await interaction.deferUpdate();

    // On failure the form comes back with the error on top, so they can fix it and retry
    const fail = (message) =>
      interaction.editReply({
        components: [notice("error", message), forms.renderDraft(draft)],
        flags: V2,
      });

    const answers = forms.normalizeAnswers(draft);
    const problems = forms.steps.flatMap((_, i) => forms.validate(i, answers));

    if (forms.nextIncompleteStep(draft.stepsDone) !== -1 || problems.length) {
      return fail(problems[0] ?? "Please complete every section before submitting.");
    }

    let report = null;

    try {
      const channelId = section("bugReports", interaction.guildId).reviewChannelId;
      const channel = channelId ? await client.channels.fetch(channelId).catch(() => null) : null;

      if (
        !channel ||
        !channel.isTextBased() ||
        !channel.isSendable() ||
        channel.guildId !== interaction.guildId
      ) {
        return fail("The bug report review channel is not configured correctly. Please contact an administrator.");
      }

      // Atomic: a double click can only turn the draft into a report once
      report = await BugReport.findOneAndUpdate(
        { _id: draft._id, status: "draft" },
        { $set: { status: "pending" }, $unset: { expiresAt: 1 } },
        { new: true }
      );
      if (!report) return; // the first click is already handling it

      const send = (withImage) =>
        channel.send({
          components: [reviewCard(report, { withImage })],
          flags: V2,
          allowedMentions: { parse: [] },
        });

      // If Discord rejects the image (dead link, odd host), post the card without it
      let reviewMessage;
      try {
        reviewMessage = await send(true);
      } catch (err) {
        if (!imageGallery(report.evidence)) throw err;
        reviewMessage = await send(false);
      }

      report.reviewChannelId = channel.id;
      report.reviewMessageId = reviewMessage.id;
      await report.save();

      return interaction.editReply({
        components: [notice("success", `Your bug report has been submitted! Your report ID is \`${report.id}\`.`)],
        flags: V2,
      });
    } catch (error) {
      console.error("Bug report submission error:", error);

      // Nothing reached the review channel, so turn it back into a draft they can retry
      if (report) {
        await BugReport.updateOne(
          { _id: report._id, status: "pending", reviewMessageId: null },
          { $set: { status: "draft", expiresAt: new Date(Date.now() + forms.DRAFT_TTL_MS) } }
        ).catch(() => {});
      }

      return fail("An error occurred while submitting your bug report. Your answers are kept, so please try again.").catch(() => {});
    }
  },
};