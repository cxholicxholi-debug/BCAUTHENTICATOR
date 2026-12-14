// discord.js v14.19+ (Components V2)
const { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType } = require("discord.js");

const { homeCard } = require("../../utils/settingsUi");
const { EPHEMERAL_V2 } = require("../../utils/ui");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("settings")
    .setDescription("Configure the bot's roles, channels and options")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    return interaction.reply({
      components: [homeCard(interaction.guild)],
      flags: EPHEMERAL_V2,
      allowedMentions: { parse: [] },
    });
  },
};
