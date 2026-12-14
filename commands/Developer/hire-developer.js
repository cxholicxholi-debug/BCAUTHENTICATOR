// discord.js v14.19+ (Components V2)
const { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType, MessageFlags } = require("discord.js");

const { section } = require("../../utils/settings");
const { COLORS, respond } = require("../../utils/ui");
const { modCard, sendModLog } = require("../../utils/guards");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("hire-developer")
    .setDescription("Give a member the Developer role")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setContexts(InteractionContextType.Guild)
    .addUserOption((o) => o.setName("member").setDescription("Who to hire").setRequired(true))
    .addStringOption((o) =>
      o.setName("note").setDescription("Optional note for the log, e.g. what they will work on").setMaxLength(200)
    ),

  async execute(interaction) {
    await interaction.deferReply({ });

    const { guild, member: hirer, user } = interaction;

    // Each server picks its own Developer role in /settings > Developer hiring
    const roleId = section("hiring", guild.id).developerRoleId;
    if (!roleId) {
      return respond(interaction, "error", "No Developer role is set for this server yet. An administrator can pick one in `/settings` > **Developer hiring**.");
    }

    const role = guild.roles.cache.get(roleId);
    if (!role) return respond(interaction, "error", "The saved Developer role no longer exists. Pick it again in `/settings` > **Developer hiring**.");

    if (role.id === guild.id || role.managed) {
      return respond(interaction, "error", "That role can't be given to members (it belongs to a bot or integration). Pick a different one in `/settings`.");
    }

    if (role.position >= guild.members.me.roles.highest.position) {
      return respond(interaction, "error", `I can't give ${role} because it's above or equal to my highest role. Move my role above it in **Server Settings > Roles**.`);
    }

    // The usual Discord rules: you can't hand out a role at or above your own, or one with powers you don't have
    if (user.id !== guild.ownerId) {
      if (hirer.roles.highest.comparePositionTo(role) <= 0) {
        return respond(interaction, "error", `You can't give ${role} because it's equal to or above your highest role.`);
      }

      const missing = interaction.memberPermissions.missing(role.permissions);
      if (missing.length) {
        return respond(interaction, "error", `${role} has permissions you don't have yourself (${missing.slice(0, 5).join(", ")}), so you can't hand it out.`);
      }
    }

    const target = interaction.options.getMember("member");
    if (!target) return respond(interaction, "error", "That person isn't in this server.");
    if (target.user.bot) return respond(interaction, "error", "Bots can't be hired.");
    if (target.roles.cache.has(role.id)) return respond(interaction, "info", `${target} already has the ${role} role.`);

    const note = interaction.options.getString("note")?.trim() || null;

    try {
      await target.roles.add(role, `Hired as developer by ${user.tag}${note ? `: ${note}` : ""}`.slice(0, 512));
    } catch (error) {
      console.error("[HIRE] Failed to add the role:", error.message);
      return respond(interaction, "error", "I couldn't give the role. Check that I have **Manage Roles** and that my role is above it.");
    }

    await respond(interaction, "success", `${target} is now a ${role}. 🎉`);

    await sendModLog(
      interaction.client,
      modCard({
        title: "💻 Developer hired",
        color: COLORS.success,
        lines: [`**Member** ${target} (\`${target.id}\`)`, `**Role** ${role}`, `**Hired by** ${user}`],
        reason: note,
      })
    );
  },
};