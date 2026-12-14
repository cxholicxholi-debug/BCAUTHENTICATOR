const { section } = require("../utils/settings");
const BugReport = require("../schemas/BugReporttemp");
const forms = require("../utils/bugReportForm-temp");
const { respond, EPHEMERAL_V2 } = require("../utils/ui");

module.exports = {
  customID: "bugreport_start",

  async execute(interaction, client) {
    if (!interaction.inGuild()) {
      return respond(interaction, "error", "Please start a bug report from the server panel.");
    }

    // Fail now instead of after someone has filled in the whole form
    if (!section("bugReports", interaction.guildId).reviewChannelId) {
      return respond(interaction, "error", "Bug reports aren't configured yet. Please contact an administrator.");
    }

    const filter = { guildId: interaction.guildId, userId: interaction.user.id, status: "draft" };
    const draft = await BugReport.findOne(filter);

    // Came back to an unfinished report: show where they were instead of a blank form
    if (draft && draft.stepsDone.length) {
      await BugReport.updateOne(filter, { $set: { expiresAt: new Date(Date.now() + forms.DRAFT_TTL_MS) } });
      return interaction.reply({ components: [forms.renderDraft(draft)], flags: EPHEMERAL_V2 });
    }

    // Fresh start: straight into the first section. The draft is created when it's submitted.
    return interaction.showModal(forms.buildModal(0, forms.normalizeAnswers(draft)));
  },
};