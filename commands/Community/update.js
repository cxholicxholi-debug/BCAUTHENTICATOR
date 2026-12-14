// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  MessageFlags,
} = require("discord.js");

const verifiedUsers = require("../../schemas/verifiedUsers");
const verifySchema = require("../../schemas/verify");
const bindSchema = require("../../schemas/groupBinds");
const CommandSettings = require("../../schemas/commandSettings");
const cooldowns = require("../../utils/cooldowns");
const { verifyHint, modCard } = require("../../utils/guards");
const { COLORS, respond, V2 } = require("../../utils/ui");

const MAX_GROUPS_SHOWN = 8;
const list = (items) => (items.length ? items.map((i) => `• ${i}`).join("\n") : "• None");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("update")
    .setDescription("Update roles")
    .setContexts(InteractionContextType.Guild)
    .addUserOption((option) => option.setName("user").setDescription("User to sync").setRequired(false)),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const { guild } = interaction;

    // Anti-nuke lock
    const settings = await CommandSettings.findOne({ Guild: guild.id }).catch((error) => {
      console.error("[UPDATE] Failed to check command settings:", error);
      return null;
    });
    if (settings?.updateDisabled) {
      return respond(
        interaction,
        "warn",
        "🔒 The `/update` command is temporarily disabled due to an anti-nuke security trigger. A Community Founder must run `/enableupdate` to turn it back on."
      );
    }

    const targetUser = interaction.options.getUser("user") ?? interaction.user;
    const isSelf = targetUser.id === interaction.user.id;

    // Anyone can sync themselves, but syncing someone else needs Manage Roles
    if (!isSelf && !interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles)) {
      return respond(interaction, "error", "You need the Manage Roles permission to update someone else's roles.");
    }

    // Roblox rate limits group lookups, so spamming this would get the bot blocked
    const cooldownKey = `update:${interaction.user.id}`;
    if (cooldowns.has(cooldownKey)) return respond(interaction, "warn", "Slow down, you can run this again in a few seconds.");
    cooldowns.add(cooldownKey, 10_000);

    try {
      // Only this server's verification (the old lookup matched a user verified in any server)
      const userData = await verifiedUsers.findOne({ Guild: guild.id, User: targetUser.id });
      if (!userData) {
        return respond(interaction, "error", `${targetUser} is not verified.${isSelf ? verifyHint() : ""}`);
      }

      if (!(await verifySchema.findOne({ Guild: guild.id }))) return respond(interaction, "error", "System not setup.");

      const bindData = await bindSchema.findOne({ Guild: guild.id });
      if (!bindData?.Binds?.length) return respond(interaction, "error", "No binds found.");

      const member = await guild.members.fetch(targetUser.id).catch(() => null);
      if (!member) return respond(interaction, "error", "That user is not a member of this server.");

      // Roblox group data
      let groups;
      try {
        const res = await fetch(`https://groups.roblox.com/v2/users/${userData.RobloxId}/groups/roles`, { signal: AbortSignal.timeout(10_000) });
        if (!res.ok) {
          console.error(`[UPDATE] Roblox API returned HTTP ${res.status}`);
          return respond(interaction, "error", "Roblox API failed. Please try again later.");
        }
        groups = (await res.json())?.data;
      } catch (error) {
        console.error("[UPDATE] Roblox API error:", error);
        return respond(interaction, "error", "Roblox API error. Please try again later.");
      }
      if (!Array.isArray(groups)) return respond(interaction, "error", "Invalid Roblox response.");

      // Which binds match the member's ranks across every configured group
      const bindGroupIds = new Set(bindData.Binds.map((b) => String(b.GroupId)));
      const userGroups = groups.filter((g) => bindGroupIds.has(String(g.group?.id)));

      const allowed = new Set();
      for (const g of userGroups) {
        const rank = Number(g.role?.rank);
        if (Number.isNaN(rank)) continue;
        for (const bind of bindData.Binds) {
          if (String(bind.GroupId) === String(g.group.id) && rank >= Number(bind.MinRank) && rank <= Number(bind.MaxRank)) {
            for (const roleId of bind.RoleIds ?? []) allowed.add(String(roleId));
          }
        }
      }

      const allBound = [...new Set(bindData.Binds.flatMap((b) => (b.RoleIds ?? []).map(String)))];

      const toAdd = [];
      const toRemove = [];
      const skipped = [];

      for (const roleId of allBound) {
        const role = guild.roles.cache.get(roleId);
        if (!role) continue; // deleted role, nothing to do

        const has = member.roles.cache.has(roleId);
        const should = allowed.has(roleId);
        if (has === should) continue;

        // Roles above the bot can't be changed. Report them instead of failing the whole sync.
        if (!role.editable) {
          skipped.push(`${role.name} (above my highest role)`);
          continue;
        }
        (should ? toAdd : toRemove).push(role);
      }

      // One request per direction instead of one per role
      const failed = [];
      if (toRemove.length) await member.roles.remove(toRemove, "Roblox group role synchronization").catch((e) => { console.error("[UPDATE] Remove failed:", e); failed.push("removing roles"); });
      if (toAdd.length) await member.roles.add(toAdd, "Roblox group role synchronization").catch((e) => { console.error("[UPDATE] Add failed:", e); failed.push("adding roles"); });

      const groupLines = userGroups.slice(0, MAX_GROUPS_SHOWN).map((g) => `${g.group.name} (${g.group.id}) · Rank ${g.role?.rank ?? "Unknown"}`);
      if (userGroups.length > MAX_GROUPS_SHOWN) groupLines.push(`…and ${userGroups.length - MAX_GROUPS_SHOWN} more`);

      const lines = [
        `👤 **User** ${targetUser}`,
        `🎮 **Roblox** ${userData.Username}`,
        "",
        `🏢 **Groups**\n${userGroups.length ? list(groupLines) : "• Not in any configured group"}`,
        "",
        `➕ **Added**\n${list(failed.includes("adding roles") ? [] : toAdd.map((r) => r.name))}`,
        "",
        `➖ **Removed**\n${list(failed.includes("removing roles") ? [] : toRemove.map((r) => r.name))}`,
      ];
      if (skipped.length) lines.push("", `⚠️ **Couldn't change**\n${list(skipped)}`);
      if (failed.length) lines.push("", `❌ Something went wrong ${failed.join(" and ")}. Check my permissions.`);

      return interaction.editReply({
        components: [modCard({ title: "🔄 Roles Synced", color: failed.length || skipped.length ? COLORS.warn : COLORS.success, lines })],
        flags: V2,
        allowedMentions: { parse: [] },
      });
    } catch (error) {
      console.error("[UPDATE] Failed to sync roles:", error);
      return respond(interaction, "error", "Something went wrong while syncing roles.").catch(() => {});
    }
  },
};
