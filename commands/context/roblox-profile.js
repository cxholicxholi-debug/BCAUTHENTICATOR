// Right-click a member > Apps > Roblox profile
const { ContextMenuCommandBuilder, ApplicationCommandType, InteractionContextType } = require("discord.js");

const { runProfile } = require("../../utils/robloxProfile");

module.exports = {
  data: new ContextMenuCommandBuilder()
    .setName("Roblox profile")
    .setType(ApplicationCommandType.User)
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    return runProfile(interaction, { discordUser: interaction.targetUser });
  },
};
