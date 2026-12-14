// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  ChannelType,
  ContainerBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  SeparatorSpacingSize,
  MessageFlags,
} = require("discord.js");

const { COLORS, text, divider, respond, V2 } = require("../../utils/ui");

const { serverName } = require("../../utils/brand");
module.exports = {
  data: new SlashCommandBuilder()
    .setName("bugreport")
    .setDescription("Post the bug report panel in a channel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setContexts(InteractionContextType.Guild)
    .addChannelOption((option) =>
      option
        .setName("channel")
        .setDescription("The channel where the bug report panel will be posted.")
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true)
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const channel = interaction.options.getChannel("channel");
    const perms = channel.permissionsFor(interaction.guild.members.me);

    if (!perms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
      return respond(interaction, "error", `I can't view or send messages in ${channel}.`);
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("bugreport_start")
        .setLabel("Report a Bug")
        .setEmoji("🐛")
        .setStyle(ButtonStyle.Primary)
    );

    const container = new ContainerBuilder()
      .setAccentColor(COLORS.brand)
      .addTextDisplayComponents(
        text(`## 🐛 ${serverName(interaction.guildId)} | Bug Reports`),
        text("Found a bug? Help us improve the server by submitting a report.")
      )
      .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
      .addTextDisplayComponents(
        text(
          [
            "**How it works**",
            "1. Press the button below to start",
            "2. Answer the questions in your DMs",
            "3. Review and submit your report",
          ].join("\n")
        ),
        text("Please provide accurate details so staff can investigate the issue.")
      )
      .addSeparatorComponents(divider())
      .addActionRowComponents(row)
      .addTextDisplayComponents(
        text(`-# Thank you for helping improve the community! • <t:${Math.floor(Date.now() / 1000)}:f>`)
      );

    try {
      const message = await channel.send({ components: [container], flags: V2 });
      return respond(interaction, "success", `Bug report panel posted in ${channel}. [Jump to message](${message.url})`);
    } catch (error) {
      console.error("Error posting bug report panel:", error);
      return respond(interaction, "error", `I couldn't post in ${channel}. Check my channel permissions.`);
    }
  },
};