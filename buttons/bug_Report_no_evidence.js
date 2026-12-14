const { getSession, questions, sendBugReportQuestion } = require("../utils/bugReportForm-temp");
const { answeredCard, NO_EVIDENCE } = require("../utils/bugReportUi");
const { respond, V2 } = require("../utils/ui");

module.exports = {
  customID: "bugreport_no_evidence",

  async execute(interaction) {
    const session = getSession(interaction.user.id);

    if (!session || session.index !== 3) {
      return respond(interaction, "error", "You don't have an active form at the evidence question.");
    }

    const question = questions[3];

    session.answers.evidence = NO_EVIDENCE;

    // Turns the prompt into its locked version (this also acknowledges the click)
    await interaction.update({
      components: [
        answeredCard({
          question,
          number: session.index + 1,
          total: questions.length,
          answer: NO_EVIDENCE,
        }),
      ],
      flags: V2,
    });

    session.promptMessage = null;
    session.index++;

    await sendBugReportQuestion(interaction.user, session);
  },
};