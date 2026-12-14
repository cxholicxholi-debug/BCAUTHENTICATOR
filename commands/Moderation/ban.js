// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  MessageFlags,
} = require("discord.js");

const { COLORS, respond, V2 } = require("../../utils/ui");
const { hierarchyError, modCard, sendModLog } = require("../../utils/guards");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("ban")
    .setDescription("Ban a user from the server")
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .setContexts(InteractionContextType.Guild)
    .addUserOption((option) => option.setName("member").setDescription("The member to ban").setRequired(true))
    .addStringOption((option) => option.setName("reason").setDescription("Reason for the ban").setMaxLength(400))
    .addIntegerOption((option) =>
      option
        .setName("delete_days")
        .setDescription("Also delete their messages from the last N days (0-7)")
        .setMinValue(0)
        .setMaxValue(7)
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    // Checked here as well as by Discord, because command permissions can be loosened in Server Settings > Integrations
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.BanMembers)) {
      return respond(interaction, "error", "You need the Ban Members permission to use this command.");
    }

    const { guild } = interaction;
    if (!guild.members.me.permissions.has(PermissionFlagsBits.BanMembers)) {
      return respond(interaction, "error", "I don't have the Ban Members permission.");
    }

    const user = interaction.options.getUser("member", true);
    const reason = interaction.options.getString("reason") ?? "No reason provided";
    const days = interaction.options.getInteger("delete_days") ?? 0;

    try {
      const member = await guild.members.fetch(user.id).catch(() => null);

      // Users who already left can still be banned by ID, so these checks only apply to current members
      if (member) {
        const problem =
          hierarchyError({ guild, member: interaction.member, target: member }) ??
          (member.bannable ? null : "I can't ban that member. Their highest role is above mine.");
        if (problem) return respond(interaction, "error", problem);
      }

      // Fetches just this user instead of the server's whole ban list
      const alreadyBanned = await guild.bans.fetch(user.id).then(() => true, () => false);
      if (alreadyBanned) return respond(interaction, "warn", "That user is already banned.");

      // DM first, because they can't receive one from a shared server once banned
      if (member) {
        await user
          .send({
            components: [modCard({ title: "🔨 You have been banned", color: COLORS.error, lines: [`**Server** ${guild.name}`], reason })],
            flags: V2,
          })
          .catch(() => {});
      }

      await guild.members.ban(user.id, {
        reason: `${reason} (by ${interaction.user.tag})`.slice(0, 512),
        deleteMessageSeconds: days * 86_400,
      });

      await interaction.editReply({
        components: [modCard({ title: "🔨 User banned", color: COLORS.success, lines: [`**User** ${user} (\`${user.id}\`)`], reason })],
        flags: V2,
        allowedMentions: { parse: [] },
      });

      await sendModLog(
        interaction.client,
        modCard({
          title: "🔨 User Banned",
          color: COLORS.error,
          lines: [
            `**User** ${user} (\`${user.id}\`)`,
            `**Moderator** ${interaction.user} (\`${interaction.user.id}\`)`,
            `**Messages deleted** ${days ? `last ${days} day(s)` : "none"}`,
          ],
          reason,
          footer: `<t:${Math.floor(Date.now() / 1000)}:F>`,
        })
      );
    } catch (error) {
      console.error("[BAN] Failed:", error);
      return respond(interaction, "error", "I couldn't ban that user. Check my permissions and role position.");
    }
  },
};
