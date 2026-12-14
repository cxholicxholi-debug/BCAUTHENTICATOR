const BugReport = require("../schemas/BugReporttemp");
const forms = require("../utils/bugReportForm-temp");
const { respond } = require("../utils/ui");

module.exports = {
  customID: "bugreport_step",

  async execute(interaction) {
    const stepIndex = Number(interaction.customId.split(":")[1]);
    if (!forms.steps[stepIndex]) return respond(interaction, "error", "Unknown section.");

    const draft = await BugReport.findOne({
      guildId: interaction.guildId,
      userId: interaction.user.id,
      status: "draft",
    });

    if (!draft) {
      return respond(interaction, "warn", "Your draft expired. Press **Report a Bug** on the panel to start again.");
    }

    return interaction.showModal(forms.buildModal(stepIndex, forms.normalizeAnswers(draft)));
  },
};