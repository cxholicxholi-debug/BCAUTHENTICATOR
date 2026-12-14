const { getSession, questions, sendSuggestionQuestion } = require("../utils/suggestionForm");
const { answeredCard, NO_REFERENCE } = require("../utils/suggestionUI");
const { respond, V2 } = require("../utils/ui");

module.exports = {
  customID: "suggestion_no_reference",

  async execute(interaction) {
    const session = getSession(interaction.user.id);

    if (!session || session.index !== 2) {
      return respond(interaction, "error", "You don't have an active form at the photo reference question.");
    }

    const question = questions[2];

    session.answers.reference = NO_REFERENCE;

    // Turns the prompt into its locked version (this also acknowledges the click)
    await interaction.update({
      components: [
        answeredCard({
          question,
          number: session.index + 1,
          total: questions.length,
          answer: NO_REFERENCE,
        }),
      ],
      flags: V2,
    });

    session.promptMessage = null;
    session.index++;

    await sendSuggestionQuestion(interaction.user, session);
  },
};