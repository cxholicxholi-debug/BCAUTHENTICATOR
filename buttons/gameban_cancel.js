const GameBanRequest = require("../schemas/gamebanrequests");
const { notice, V2 } = require("../utils/ui");

module.exports = {
  customID: "gameban_cancel",

  async execute(interaction) {
    // A request that is mid-submit can't be cancelled, so a ban can never be half-cancelled
    const { deletedCount } = await GameBanRequest.deleteOne({
      guildId: interaction.guildId,
      userId: interaction.user.id,
      status: "draft",
      submittingAt: null,
    });

    // The ephemeral message itself becomes the confirmation, so stale buttons disappear
    return interaction.update({
      components: [
        deletedCount
          ? notice("info", "Your game ban request has been cancelled. Nothing was submitted.")
          : notice("warn", "There is no active game ban request to cancel."),
      ],
      flags: V2,
    });
  },
};
