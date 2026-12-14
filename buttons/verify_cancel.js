const verifyCodes = require("../schemas/verifyCodes");
const VerifyOAuth = require("../schemas/verifyOAuth");
const { notice, V2 } = require("../utils/ui");

module.exports = {
  customID: "verify_cancel",

  async execute(interaction) {
    const filter = { Guild: interaction.guild.id, User: interaction.user.id };
    const [oauth, legacy] = await Promise.all([VerifyOAuth.deleteMany(filter), verifyCodes.deleteOne(filter)]);

    // The step card becomes the confirmation, so the sign-in button disappears
    return interaction.update({
      components: [
        oauth.deletedCount || legacy.deletedCount
          ? notice("info", "Verification cancelled. Press **Verify** on the panel to start again.")
          : notice("warn", "This verification session is no longer active."),
      ],
      flags: V2,
    });
  },
};