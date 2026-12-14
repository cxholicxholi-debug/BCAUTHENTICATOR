const { authorize, decidedLabel, buildDenyModal } = require("../utils/gamebanApproval");
const { respond } = require("../utils/ui");

module.exports = {
  customID: "gameban_deny", // handles gameban_deny:<requestId>

  async execute(interaction) {
    const request = await authorize(interaction);
    if (!request) return;

    if (request.status !== "pending") {
      return respond(interaction, "warn", `This request was already ${decidedLabel(request.status)}.`);
    }

    // Optional reason first (showModal must be the first response)
    return interaction.showModal(buildDenyModal(request._id));
  },
};
