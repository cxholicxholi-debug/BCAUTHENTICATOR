// discord.js v14.19+ (Components V2)
const { SlashCommandBuilder, InteractionContextType } = require("discord.js");

const { runProfile } = require("../../utils/robloxProfile");
const { ROBLOX_NAME } = require("../../utils/guards");
const { respond } = require("../../utils/ui");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("roblox-info")
    .setDescription("Look up a Roblox profile")
    .setContexts(InteractionContextType.Guild)
    .addUserOption((o) => o.setName("user").setDescription("A verified member (uses their linked Roblox account)"))
    .addStringOption((o) => o.setName("username").setDescription("Or type a Roblox username").setMinLength(3).setMaxLength(20)),

  async execute(interaction) {
    const username = interaction.options.getString("username")?.trim();
    const discordUser = interaction.options.getUser("user");

    if (username && !ROBLOX_NAME.test(username)) {
      return respond(interaction, "error", "That isn't a valid Roblox username (3-20 letters, numbers or underscores).");
    }

    // A typed username wins, otherwise the chosen member, otherwise yourself
    return runProfile(interaction, username ? { username } : { discordUser: discordUser ?? interaction.user });
  },
};
