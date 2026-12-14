const { respond } = require("../utils/ui");

// Left over from the bio-code method. Roblox stopped letting bots read bios, so old messages point people to the new way.
module.exports = {
  customID: "verify_switch",

  async execute(interaction) {
    return respond(
      interaction,
      "info",
      "Verifying with a bio code doesn't work any more. Go to the verification panel and press **Verify** to sign in with Roblox instead."
    );
  },
};