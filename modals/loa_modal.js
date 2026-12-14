// modals/loa_modal.js
const { requestCard } = require("../utils/loaUi");
const { section } = require("../utils/settings");
const { respond, V2 } = require("../utils/ui");

module.exports = {
  customID: "loa_modal",

  async execute(interaction) {
    const channel = await interaction.guild.channels
      .fetch(section("loa", interaction.guildId).reviewChannelId)
      .catch(() => null);

    if (!channel?.isSendable()) {
      console.error("loa.reviewChannelId is missing or invalid (set it in /settings)");
      return respond(interaction, "error", "The LOA channel isn't set up. Please tell an administrator.");
    }

    const get = (id) => interaction.fields.getTextInputValue(id).trim();

    try {
      await channel.send({
        components: [
          requestCard({
            userId: interaction.user.id,
            name: get("name"),
            position: get("position"),
            duration: get("duration"),
            reason: get("reason"),
          }),
        ],
        flags: V2,
        allowedMentions: { parse: [] },
      });
    } catch (error) {
      console.error("LOA submit error:", error);
      return respond(interaction, "error", "I couldn't send your request to staff. Please try again.");
    }

    return respond(interaction, "success", "**LOA request submitted!** You'll get a DM once it's reviewed.");
  },
};