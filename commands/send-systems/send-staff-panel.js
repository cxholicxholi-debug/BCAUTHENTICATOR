// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  ChannelType,
  MessageFlags,
} = require("discord.js");

const { respond, V2 } = require("../../utils/ui");
const { staffPanelCard } = require("../../utils/staffpannel");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("send-staff-panel")
    .setDescription("Send the unified staff panel (Game Ban + LOA)")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setContexts(InteractionContextType.Guild)
    .addChannelOption((option) =>
      option
        .setName("channel")
        .setDescription("Where to send the panel")
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true)
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const channel = interaction.options.getChannel("channel", true);
    const perms = channel.permissionsFor(interaction.guild.members.me);

    if (!perms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
      return respond(interaction, "error", `I can't view or send messages in ${channel}.`);
    }

    try {
      const message = await channel.send({
        components: [staffPanelCard(interaction.guild)],
        flags: V2,
        allowedMentions: { parse: [] },
      });
      return respond(interaction, "success", `Staff panel sent to ${channel}. [Jump to message](${message.url})`);
    } catch (error) {
      console.error("Failed to send staff panel:", error);
      return respond(interaction, "error", `I couldn't post in ${channel}. Check my channel permissions.`);
    }
  },
};
