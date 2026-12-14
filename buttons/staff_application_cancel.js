const StaffApplication = require("../schemas/staffapplications");
const { notice, V2 } = require("../utils/ui");

module.exports = {
  customID: "staff_application_cancel",

  async execute(interaction) {
    const { deletedCount } = await StaffApplication.deleteOne({
      guildId: interaction.guildId,
      userId: interaction.user.id,
      status: "draft",
    });

    // The ephemeral message itself becomes the confirmation, so stale buttons disappear
    return interaction.update({
      components: [
        deletedCount
          ? notice("info", "**Application cancelled.** You can apply again whenever applications are open.")
          : notice("warn", "There is no active application to cancel."),
      ],
      flags: V2,
    });
  },
};