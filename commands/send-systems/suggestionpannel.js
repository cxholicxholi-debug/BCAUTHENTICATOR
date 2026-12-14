// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  ContainerBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  SeparatorSpacingSize,
  MessageFlags,
} = require("discord.js");

const { COLORS, text, divider, respond, V2 } = require("../../utils/ui");

const { section } = require("../../utils/settings");
const { serverName } = require("../../utils/brand");
module.exports = {
  admin: true,

  data: new SlashCommandBuilder()
    .setName("suggestionpanel")
    .setDescription("Post the suggestion panel.")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setContexts(InteractionContextType.Guild),

  async execute(interaction, client) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const channelId = section("suggestions", interaction.guildId).panelChannelId;
    if (!channelId) {
      return respond(interaction, "error", "Set the suggestion panel channel first in `/settings` > Suggestions.");
    }

    const channel = await client.channels.fetch(channelId).catch(() => null);
    if (
      !channel ||
      !channel.isTextBased() ||
      !channel.isSendable() ||
      channel.guildId !== interaction.guildId
    ) {
      return respond(
        interaction,
        "error",
        "The configured suggestion panel channel is unavailable or belongs to another server."
      );
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("suggestion_start")
        .setLabel("Submit a Suggestion")
        .setEmoji("💡")
        .setStyle(ButtonStyle.Primary)
    );

    const container = new ContainerBuilder()
      .setAccentColor(COLORS.brand)
      .addTextDisplayComponents(
        text(`## 💡 ${serverName(interaction.guildId)} | Suggestions`),
        text(
          `Have an idea that could improve **${serverName(interaction.guildId)}**? We want to hear from you!\n\n` +
            "Press the button below and I'll walk you through it in your DMs. Your submission goes to our team for review."
        )
      )
      .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
      .addTextDisplayComponents(
        text(
          [
            "**You'll be asked**",
            "- What is your suggestion?",
            `- How will it improve ${serverName(interaction.guildId)}?`,
            "- A photo reference *(optional)*",
          ].join("\n")
        ),
        text("Please be respectful and constructive, and give enough detail for the team to understand your idea.")
      )
      .addSeparatorComponents(divider())
      .addActionRowComponents(row)
      .addTextDisplayComponents(
        text(`-# ${serverName(interaction.guildId)} • Community Suggestions • <t:${Math.floor(Date.now() / 1000)}:f>`)
      );

    try {
      const message = await channel.send({ components: [container], flags: V2 });
      return respond(interaction, "success", `Suggestion panel posted in ${channel}. [Jump to message](${message.url})`);
    } catch (err) {
      console.error("Failed to post suggestion panel:", err);
      return respond(interaction, "error", `I couldn't post in ${channel}. Check my channel permissions.`);
    }
  },
};