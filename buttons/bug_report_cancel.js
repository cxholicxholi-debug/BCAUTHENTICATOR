const BugReport = require("../schemas/BugReporttemp");
const { notice, V2 } = require("../utils/ui");

module.exports = {
  customID: "bugreport_cancel",

  async execute(interaction) {
    const result = await BugReport.deleteOne({
      guildId: interaction.guildId,
      userId: interaction.user.id,
      status: "draft",
    });

    // The form message itself becomes the confirmation, so stale buttons disappear
    return interaction.update({
      components: [
        result.deletedCount
          ? notice("info", "Your bug report has been cancelled. Nothing was submitted.")
          : notice("warn", "This bug report form is no longer active."),
      ],
      flags: V2,
    });
  },
};