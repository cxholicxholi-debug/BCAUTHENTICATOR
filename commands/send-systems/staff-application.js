// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  ChannelType,
  MessageFlags,
  resolveColor,
} = require("discord.js");

const Settings = require("../../schemas/staffapplicationssettings");
const { section } = require("../../utils/settings");
const StaffApplication = require("../../schemas/staffapplications");
const { questions } = require("../../utils/staffApplications");
const { panelCard } = require("../../utils/staffApplicationUi");
const { respond, V2 } = require("../../utils/ui");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("staff-application")
    .setDescription("Manage staff applications")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((sub) =>
      sub
        .setName("send")
        .setDescription("Send the application panel")
        .addChannelOption((option) =>
          option
            .setName("channel")
            .setDescription("Panel channel")
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub.setName("enable").setDescription("Enable applications")
    )
    .addSubcommand((sub) =>
      sub.setName("disable").setDescription("Disable applications")
    )
    .addSubcommand((sub) =>
      sub
        .setName("reset-cooldown")
        .setDescription("Reset a user's staff application cooldown")
        .addUserOption((option) =>
          option
            .setName("user")
            .setDescription("The user whose cooldown you want to reset")
            .setRequired(true)
        )
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const sub = interaction.options.getSubcommand();

    if (sub === "enable" || sub === "disable") {
      const enabled = sub === "enable";

      await Settings.findOneAndUpdate(
        { guildId: interaction.guildId },
        { $set: { enabled, updatedBy: interaction.user.id, updatedAt: new Date() } },
        { upsert: true }
      );

      return respond(
        interaction,
        "success",
        `Staff applications **${enabled ? "enabled" : "disabled"}**.`
      );
    }

    if (sub === "reset-cooldown") {
      const user = interaction.options.getUser("user");

      const latestDenial = await StaffApplication.findOne({
        guildId: interaction.guildId,
        userId: user.id,
        status: "denied",
      }).sort({ reviewedAt: -1 });

      if (!latestDenial) {
        return respond(
          interaction,
          "info",
          `${user} has no denied staff application to reset the cooldown for.`
        );
      }

      latestDenial.reviewedAt = new Date(0);
      await latestDenial.save();

      return respond(
        interaction,
        "success",
        `Reset the staff application cooldown for ${user}. They can apply again, provided they meet the other requirements.`
      );
    }

    const channel = interaction.options.getChannel("channel");
    const perms = channel.permissionsFor(interaction.guild.members.me);

    if (!perms?.has([
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
    ])) {
      return respond(
        interaction,
        "error",
        `I can't view or send messages in ${channel}.`
      );
    }

    try {
      // resolveColor handles hex strings ("#5865F2"), numbers, and color names
      const color = resolveColor(
        section("staffApplications", interaction.guildId).panelColor ?? "#5865F2"
      );

      const message = await channel.send({
        components: [panelCard({ color, questionCount: questions.length })],
        flags: V2,
      });

      return respond(
        interaction,
        "success",
        `Application panel sent to ${channel}. [Jump to message](${message.url})`
      );
    } catch (error) {
      console.error("Failed to send staff application panel:", error);
      return respond(
        interaction,
        "error",
        `I couldn't post in ${channel}. Check my permissions in that channel.`
      );
    }
  },
};
