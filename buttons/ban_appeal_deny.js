// buttons/ban_appeal_deny.js
const { authorize, buildDenyModal } = require("../utils/banAppeals");
const { respond } = require("../utils/ui");

module.exports = {
  customID: "ban_appeal_deny", // handles ban_appeal_deny:<appealId>

  async execute(interaction) {
    const appeal = await authorize(interaction);
    if (!appeal) return;

    if (appeal.status !== "pending") {
      return respond(interaction, "warn", `This appeal has already been ${appeal.status}.`);
    }

    // Optional reason first (showModal must be the first response)
    return interaction.showModal(buildDenyModal(appeal._id));
  },
};