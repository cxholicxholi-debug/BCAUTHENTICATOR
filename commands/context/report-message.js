// Right-click a message > Apps > Report message
const {
  ContextMenuCommandBuilder,
  ApplicationCommandType,
  InteractionContextType,
  ContainerBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");

const { section } = require("../../utils/settings");
const cooldowns = require("../../utils/cooldowns");
const { COLORS, text, divider, respond, V2 } = require("../../utils/ui");

module.exports = {
  data: new ContextMenuCommandBuilder()
    .setName("Report message")
    .setType(ApplicationCommandType.Message)
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const message = interaction.targetMessage;

    if (message.author.id === interaction.user.id) return respond(interaction, "warn", "You can't report your own message.");
    if (message.author.bot) return respond(interaction, "warn", "You can't report a bot's message.");

    const channelId = section("moderation").reportChannelId;
    const channel = channelId ? await interaction.client.channels.fetch(channelId).catch(() => null) : null;
    if (!channel?.isSendable()) return respond(interaction, "error", "Reports aren't set up yet. An administrator can choose a report channel in /settings.");

    // One report every 30 seconds per person, so the report channel can't be flooded
    const key = `report:${interaction.user.id}`;
    if (cooldowns.has(key)) return respond(interaction, "warn", "Slow down, you can report again in a few seconds.");
    cooldowns.add(key, 30_000);

    const body = message.content ? message.content.slice(0, 800) : "*(no text)*";
    const attachments = message.attachments.size ? `\n📎 ${message.attachments.size} attachment(s)` : "";

    const card = new ContainerBuilder()
      .setAccentColor(COLORS.warn)
      .addTextDisplayComponents(
        text("## 🚩 Message reported"),
        text(`**Author** ${message.author} (\`${message.author.id}\`)\n**Channel** ${message.channel}\n**Reported by** ${interaction.user}`)
      )
      .addSeparatorComponents(divider())
      .addTextDisplayComponents(text(`>>> ${body}${attachments}`))
      .addSeparatorComponents(divider())
      .addActionRowComponents(
        new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel("Jump to message").setStyle(ButtonStyle.Link).setURL(message.url))
      );

    try {
      await channel.send({ components: [card], flags: V2, allowedMentions: { parse: [] } });
    } catch (error) {
      console.error("[REPORT] Failed to send:", error.message);
      return respond(interaction, "error", "I couldn't send your report. Please try again later.");
    }

    return respond(interaction, "success", "Thanks, the message was reported to the staff team.");
  },
};
