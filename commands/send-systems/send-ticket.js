// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  InteractionContextType,
  MessageFlags,
} = require("discord.js");

const { respond, V2 } = require("../../utils/ui");
const { ticketPanel } = require("../../utils/ticketUI");
const { trackPanel } = require("../../utils/ticketPanels");

module.exports = {
  admin: true,

  data: new SlashCommandBuilder()
    .setName("send-ticket")
    .setDescription("Manage the ticket panel")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((command) =>
      command
        .setName("send")
        .setDescription("Send the ticket panel")
        .addChannelOption((option) =>
          option
            .setName("channel")
            .setDescription("The channel to send the panel in")
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true)
        )
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    switch (interaction.options.getSubcommand()) {
      case "send": {
        const channel = interaction.options.getChannel("channel");
        const perms = channel.permissionsFor(interaction.guild.members.me);

        if (!perms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
          return respond(interaction, "error", `I can't view or send messages in ${channel}.`);
        }

        try {
          const message = await channel.send({
            components: [ticketPanel(interaction.guild)],
            flags: V2,
          });
          // Remembered so it updates by itself when ticket options are added, edited or deleted
          await trackPanel(interaction.guildId, channel.id, message.id);
          return respond(interaction, "success", `Ticket panel sent in ${channel}. [Jump to message](${message.url})`);
        } catch (err) {
          console.error("Failed to send ticket panel:", err);
          return respond(interaction, "error", "Failed to send the ticket panel.");
        }
      }
    }
  },
};