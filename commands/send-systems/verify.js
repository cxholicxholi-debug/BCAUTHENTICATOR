// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  InteractionContextType,
  MessageFlags,
} = require("discord.js");

const verifySchema = require("../../schemas/verify");
const verifyCodes = require("../../schemas/verifyCodes");
const verifiedUsers = require("../../schemas/verifiedUsers");
const verifyBlacklist = require("../../schemas/verifyBlacklist");
const verifyAudit = require("../../schemas/verifyAudit");
const roblox = require("../../utils/roblox");
const core = require("../../utils/verifyCore");
const { respond, V2 } = require("../../utils/ui");
const ui = require("../../utils/verifyUI");

const TEXT_CHANNELS = [ChannelType.GuildText, ChannelType.GuildAnnouncement];

const userOpt = (o, desc = "Member") => o.setName("user").setDescription(desc).setRequired(true);

module.exports = {
  admin: true,

  data: new SlashCommandBuilder()
    .setName("verify")
    .setDescription("Roblox verification system")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setContexts(InteractionContextType.Guild)

    .addSubcommand((c) =>
      c
        .setName("setup")
        .setDescription("Setup (or reconfigure) the verification system")
        .addChannelOption((o) =>
          o.setName("channel").setDescription("Verification channel").addChannelTypes(...TEXT_CHANNELS).setRequired(true)
        )
        .addRoleOption((o) => o.setName("role").setDescription("Verified role").setRequired(true))
        .addChannelOption((o) =>
          o.setName("logs").setDescription("Logs channel").addChannelTypes(...TEXT_CHANNELS).setRequired(true)
        )
        .addRoleOption((o) =>
          o.setName("unverified-role").setDescription("Role for unverified members (removed on verify)")
        )
    )
    .addSubcommand((c) =>
      c
        .setName("config")
        .setDescription("Change verification settings (only the options you set are changed)")
        .addBooleanOption((o) => o.setName("enabled").setDescription("Pause or resume verification"))
        .addIntegerOption((o) =>
          o.setName("min-account-age").setDescription("Minimum Roblox account age in days (0 = off)").setMinValue(0).setMaxValue(3650)
        )
        .addStringOption((o) =>
          o.setName("nickname").setDescription("Template: {roblox} {display} {discord} {rank}").setMaxLength(60)
        )
        .addStringOption((o) =>
          o.setName("nickname-no-rank").setDescription("Nickname when a member has no rank, e.g. {roblox}").setMaxLength(60)
        )
        .addIntegerOption((o) =>
          o.setName("nickname-group").setDescription("Group ID the {rank} comes from (0 = use the required group)").setMinValue(0)
        )
        .addIntegerOption((o) =>
          o.setName("group").setDescription("Required Roblox group ID (0 = remove)").setMinValue(0)
        )
        .addBooleanOption((o) => o.setName("group-required").setDescription("Require membership of that group"))
        .addBooleanOption((o) => o.setName("auto-restore").setDescription("Re-give roles when verified members rejoin"))
        .addIntegerOption((o) =>
          o.setName("code-ttl").setDescription("Minutes a code stays valid").setMinValue(1).setMaxValue(60)
        )
        .addIntegerOption((o) =>
          o.setName("max-attempts").setDescription("Bio checks allowed per code").setMinValue(1).setMaxValue(10)
        )
        .addRoleOption((o) => o.setName("unverified-role").setDescription("Set the unverified role"))
        .addBooleanOption((o) => o.setName("clear-unverified-role").setDescription("Remove the unverified role setting"))
    )
    .addSubcommand((c) => c.setName("send-message").setDescription("Send the verification panel"))
    .addSubcommand((c) => c.setName("status").setDescription("Show the current configuration and group binds"))
    .addSubcommand((c) =>
      c
        .setName("lookup")
        .setDescription("Look up a verified member")
        .addUserOption((o) => o.setName("user").setDescription("Discord member"))
        .addStringOption((o) => o.setName("roblox").setDescription("Roblox username"))
    )
    .addSubcommand((c) =>
      c
        .setName("force")
        .setDescription("Link a member to a Roblox account without a code")
        .addUserOption((o) => userOpt(o))
        .addStringOption((o) => o.setName("roblox").setDescription("Roblox username").setRequired(true))
    )
    .addSubcommand((c) =>
      c
        .setName("unlink")
        .setDescription("Remove a member's verification")
        .addUserOption((o) => userOpt(o))
        .addStringOption((o) => o.setName("reason").setDescription("Reason (kept in history)").setMaxLength(200))
    )
    .addSubcommand((c) =>
      c.setName("sync").setDescription("Refresh a member's roles and nickname from Roblox").addUserOption((o) => userOpt(o))
    )
    .addSubcommandGroup((g) =>
      g
        .setName("blacklist")
        .setDescription("Block accounts from verifying")
        .addSubcommand((c) =>
          c
            .setName("add")
            .setDescription("Block a Discord user and/or Roblox account")
            .addUserOption((o) => o.setName("user").setDescription("Discord member"))
            .addStringOption((o) => o.setName("roblox").setDescription("Roblox username"))
            .addStringOption((o) => o.setName("reason").setDescription("Reason").setMaxLength(200))
        )
        .addSubcommand((c) =>
          c
            .setName("remove")
            .setDescription("Unblock a Discord user and/or Roblox account")
            .addUserOption((o) => o.setName("user").setDescription("Discord member"))
            .addStringOption((o) => o.setName("roblox").setDescription("Roblox username"))
        )
        .addSubcommand((c) => c.setName("list").setDescription("Show the blacklist"))
    )
    .addSubcommand((c) =>
      c.setName("history").setDescription("Show a member's verification history").addUserOption((o) => userOpt(o))
    )
    .addSubcommand((c) => c.setName("stats").setDescription("Show verification statistics"))
    .addSubcommand((c) => c.setName("disable").setDescription("Remove the whole setup (verified links are kept)")),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const { guild } = interaction;
    const group = interaction.options.getSubcommandGroup(false);
    const sub = interaction.options.getSubcommand();
    const key = group ? `${group}.${sub}` : sub;

    const config = await core.getConfig(guild.id);
    const ctx = { interaction, guild, config };

    const needsSetup = !["setup", "disable"].includes(key);
    if (needsSetup && !config) return respond(interaction, "error", "Run `/verify setup` first.");

    try {
      return await handlers[key](ctx);
    } catch (err) {
      if (err instanceof core.VerifyError) return respond(interaction, "error", err.message);
      if (err instanceof roblox.RobloxError) return respond(interaction, "error", roblox.describeError(err));
      console.error(`/verify ${key} error:`, err);
      return respond(interaction, "error", "Something went wrong. Check the console.");
    }
  },
};

/* ------------------------------------------------------------------ */

async function robloxProfile(name) {
  if (!roblox.USERNAME_RE.test(name)) throw new core.VerifyError(`**${name}** isn't a valid Roblox username.`);
  const found = await roblox.findUserByUsername(name);
  if (!found) throw new core.VerifyError(`Roblox user **${name}** not found.`);
  const profile = await roblox.getUserById(found.id);
  if (!profile) throw new core.VerifyError(`Roblox user **${name}** not found.`);
  return profile;
}

async function fetchMember(guild, userId) {
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) throw new core.VerifyError("That user isn't in this server.");
  return member;
}

const showConfig = async (interaction, guild, config) =>
  ui.present(interaction, ui.configCard(config, await core.loadBinds(guild.id)));

const hasName = (t) => /\{(roblox|display|discord)\}/i.test(t);

const handlers = {
  async setup({ interaction, guild }) {
    const o = interaction.options;
    const channel = o.getChannel("channel");
    const role = o.getRole("role");
    const logs = o.getChannel("logs");
    const unverified = o.getRole("unverified-role");
    const me = guild.members.me;

    if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return respond(interaction, "error", "I need the **Manage Roles** permission first.");
    }
    for (const r of [role, unverified].filter(Boolean)) {
      const problem = core.assignableError(guild, r);
      if (problem) return respond(interaction, "error", problem);
    }
    if (unverified && unverified.id === role.id) {
      return respond(interaction, "error", "The unverified role can't be the same as the verified role.");
    }

    const needed = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages];
    for (const ch of [channel, logs]) {
      if (!ch.permissionsFor(me)?.has(needed)) {
        return respond(interaction, "error", `I can't view or send messages in ${ch}.`);
      }
    }

    const set = { Channel: channel.id, Role: role.id, Logs: logs.id };
    if (unverified) set.UnverifiedRole = unverified.id;

    const saved = await verifySchema.findOneAndUpdate({ Guild: guild.id }, { $set: set }, { upsert: true, new: true });

    await core.audit({ Guild: guild.id, Action: "setup", Actor: interaction.user.id });
    return showConfig(interaction, guild, saved);
  },

  async config({ interaction, guild, config }) {
    const o = interaction.options;
    const set = {};

    const enabled = o.getBoolean("enabled");
    if (enabled !== null) set.Enabled = enabled;

    const age = o.getInteger("min-account-age");
    if (age !== null) set.MinAccountAgeDays = age;

    const nick = o.getString("nickname");
    if (nick !== null) {
      if (!hasName(nick)) {
        return respond(interaction, "error", "The nickname must include `{roblox}`, `{display}` or `{discord}`, otherwise everyone gets the same name.");
      }
      set.NicknameTemplate = nick;
    }

    const noRank = o.getString("nickname-no-rank");
    if (noRank !== null) {
      if (!hasName(noRank) || /\{rank\}/i.test(noRank)) {
        return respond(interaction, "error", "The no-rank nickname must include `{roblox}`, `{display}` or `{discord}`, and can't use `{rank}`.");
      }
      set.NicknameNoRank = noRank;
    }

    const nickGroup = o.getInteger("nickname-group");
    if (nickGroup !== null) {
      if (nickGroup === 0) {
        set.NicknameGroupId = null;
      } else {
        const g = await roblox.getGroup(nickGroup);
        if (!g) return respond(interaction, "error", `Roblox group \`${nickGroup}\` doesn't exist.`);
        set.NicknameGroupId = nickGroup;
      }
    }

    const groupId = o.getInteger("group");
    if (groupId !== null) {
      if (groupId === 0) {
        Object.assign(set, { GroupId: null, GroupName: null, GroupRequired: false });
      } else {
        const g = await roblox.getGroup(groupId);
        if (!g) return respond(interaction, "error", `Roblox group \`${groupId}\` doesn't exist.`);
        set.GroupId = groupId;
        set.GroupName = g.name;
      }
    }

    const required = o.getBoolean("group-required");
    if (required !== null) {
      const effective = "GroupId" in set ? set.GroupId : config.GroupId;
      if (required && !effective) return respond(interaction, "error", "Set a `group` first, then require membership.");
      set.GroupRequired = required;
    }

    const restore = o.getBoolean("auto-restore");
    if (restore !== null) set.AutoRestore = restore;

    const ttl = o.getInteger("code-ttl");
    if (ttl !== null) set.CodeTtlMinutes = ttl;

    const attempts = o.getInteger("max-attempts");
    if (attempts !== null) set.MaxAttempts = attempts;

    const unverified = o.getRole("unverified-role");
    if (unverified) {
      const problem = core.assignableError(guild, unverified);
      if (problem) return respond(interaction, "error", problem);
      if (unverified.id === config.Role) {
        return respond(interaction, "error", "The unverified role can't be the same as the verified role.");
      }
      set.UnverifiedRole = unverified.id;
    }
    if (o.getBoolean("clear-unverified-role")) set.UnverifiedRole = null;

    if (!Object.keys(set).length) return respond(interaction, "warn", "Pick at least one setting to change.");

    const updated = await verifySchema.findOneAndUpdate({ Guild: guild.id }, { $set: set }, { new: true });
    await core.audit({ Guild: guild.id, Action: "config", Actor: interaction.user.id, Detail: Object.keys(set).join(", ") });
    return showConfig(interaction, guild, updated);
  },

  async "send-message"({ interaction, guild, config }) {
    const target = await guild.channels.fetch(config.Channel).catch(() => null);
    if (!target?.isTextBased()) {
      return respond(interaction, "error", "The verification channel no longer exists. Run `/verify setup` again.");
    }

    try {
      const message = await target.send({ components: [ui.verifyPanel(config)], flags: V2 });
      return respond(interaction, "success", `Panel sent to ${target}. [Jump to message](${message.url})`);
    } catch {
      return respond(interaction, "error", `I couldn't post in ${target}. Check my channel permissions.`);
    }
  },

  async status({ interaction, guild, config }) {
    return showConfig(interaction, guild, config);
  },

  async lookup({ interaction, guild }) {
    const user = interaction.options.getUser("user");
    const name = interaction.options.getString("roblox");
    if (!user && !name) return respond(interaction, "error", "Provide a Discord member or a Roblox username.");

    let record;
    let robloxUser = null;

    if (user) {
      record = await verifiedUsers.findOne({ Guild: guild.id, User: user.id });
    } else {
      robloxUser = await robloxProfile(name);
      record = await verifiedUsers.findOne({ Guild: guild.id, RobloxId: robloxUser.id });
    }

    if (!record) {
      return respond(interaction, "info", user ? `${user} isn't verified.` : `**${robloxUser.name}** isn't linked to anyone here.`);
    }

    const [profile, avatar, bDiscord, bRoblox] = await Promise.all([
      roblox.getUserById(record.RobloxId).catch(() => null),
      roblox.getAvatar(record.RobloxId),
      core.isBlacklisted(guild.id, "discord", record.User),
      core.isBlacklisted(guild.id, "roblox", record.RobloxId),
    ]);

    return ui.present(interaction, ui.lookupCard({ record, profile, avatar, blacklisted: Boolean(bDiscord || bRoblox) }));
  },

  async force({ interaction, guild, config }) {
    const user = interaction.options.getUser("user", true);
    const member = await fetchMember(guild, user.id);
    const profile = await robloxProfile(interaction.options.getString("roblox", true));

    const linked = await verifiedUsers.exists({ Guild: guild.id, RobloxId: profile.id, User: { $ne: user.id } });
    if (linked) return respond(interaction, "error", "That Roblox account is already linked to another member.");

    const groups = await core.fetchGroups(profile.id, config);

    const result = await core.linkMember({
      guild,
      member,
      config,
      profile,
      groups,
      method: "force",
      actorId: interaction.user.id,
    });

    const avatar = await roblox.getAvatar(profile.id);
    await ui.sendLog(
      guild,
      config,
      ui.logCard({
        title: "🛠️ Verification forced",
        color: 0xfee75c,
        discordId: user.id,
        robloxId: profile.id,
        robloxName: profile.name,
        avatar,
        actorId: interaction.user.id,
      })
    );

    return ui.present(interaction, ui.successCard({ profile, avatar, config, result }));
  },

  async unlink({ interaction, guild, config }) {
    const user = interaction.options.getUser("user", true);
    const reason = interaction.options.getString("reason");

    const exists = await verifiedUsers.exists({ Guild: guild.id, User: user.id });
    if (!exists) return respond(interaction, "warn", `${user} isn't verified.`);

    const member = await guild.members.fetch(user.id).catch(() => null);
    const record = await core.unlinkMember({ guild, userId: user.id, member, config, actorId: interaction.user.id, reason });

    await ui.sendLog(
      guild,
      config,
      ui.logCard({
        title: "🔓 Verification removed",
        color: 0xed4245,
        discordId: user.id,
        robloxId: record?.RobloxId,
        robloxName: record?.Username,
        actorId: interaction.user.id,
        extra: reason ? [`**Reason** ${reason}`] : [],
      })
    );

    return respond(interaction, "success", `Unlinked ${user}${member ? "" : " (they're not in the server, so only the record was removed)"}.`);
  },

  async sync({ interaction, guild, config }) {
    const user = interaction.options.getUser("user", true);
    const member = await fetchMember(guild, user.id);

    const result = await core.syncMember({ guild, member, config, actorId: interaction.user.id });
    const avatar = await roblox.getAvatar(result.profile.id);
    return ui.present(interaction, ui.syncCard({ result, avatar }));
  },

  async "blacklist.add"({ interaction, guild }) {
    const user = interaction.options.getUser("user");
    const name = interaction.options.getString("roblox");
    const reason = interaction.options.getString("reason") ?? "No reason given";
    if (!user && !name) return respond(interaction, "error", "Provide a Discord member and/or a Roblox username.");

    const added = [];
    const upsert = (Type, Target, Label) =>
      verifyBlacklist.updateOne(
        { Guild: guild.id, Type, Target: String(Target) },
        { $set: { Label, Reason: reason, AddedBy: interaction.user.id } },
        { upsert: true }
      );

    if (user) {
      await upsert("discord", user.id, user.username);
      added.push(`${user}`);
    }
    if (name) {
      const profile = await robloxProfile(name);
      await upsert("roblox", profile.id, profile.name);
      added.push(`Roblox **${profile.name}**`);
    }

    await core.audit({ Guild: guild.id, Action: "blacklist", User: user?.id ?? null, Actor: interaction.user.id, Detail: reason });
    return respond(interaction, "success", `Blacklisted ${added.join(" and ")}.\n-# This blocks future verification. Use \`/verify unlink\` to remove an existing link.`);
  },

  async "blacklist.remove"({ interaction, guild }) {
    const user = interaction.options.getUser("user");
    const name = interaction.options.getString("roblox");
    if (!user && !name) return respond(interaction, "error", "Provide a Discord member and/or a Roblox username.");

    let removed = 0;
    if (user) removed += (await verifyBlacklist.deleteOne({ Guild: guild.id, Type: "discord", Target: user.id })).deletedCount;
    if (name) {
      const profile = await robloxProfile(name);
      removed += (await verifyBlacklist.deleteOne({ Guild: guild.id, Type: "roblox", Target: String(profile.id) })).deletedCount;
    }

    if (!removed) return respond(interaction, "warn", "Nothing matching was on the blacklist.");
    await core.audit({ Guild: guild.id, Action: "unblacklist", User: user?.id ?? null, Actor: interaction.user.id });
    return respond(interaction, "success", "Removed from the blacklist.");
  },

  async "blacklist.list"({ interaction, guild }) {
    const entries = await verifyBlacklist.find({ Guild: guild.id }).sort({ AddedAt: -1 }).limit(15);
    return ui.present(interaction, ui.blacklistCard(entries));
  },

  async history({ interaction, guild }) {
    const user = interaction.options.getUser("user", true);
    const entries = await verifyAudit.find({ Guild: guild.id, User: user.id }).sort({ createdAt: -1 }).limit(10);
    return ui.present(interaction, ui.historyCard(user.id, entries));
  },

  async stats({ interaction, guild }) {
    const day = new Date(Date.now() - 86_400_000);
    const week = new Date(Date.now() - 7 * 86_400_000);

    const [verified, forced, pending, blacklisted, last24h, lastWeek] = await Promise.all([
      verifiedUsers.countDocuments({ Guild: guild.id }),
      verifiedUsers.countDocuments({ Guild: guild.id, Method: "force" }),
      verifyCodes.countDocuments({ Guild: guild.id }),
      verifyBlacklist.countDocuments({ Guild: guild.id }),
      verifiedUsers.countDocuments({ Guild: guild.id, VerifiedAt: { $gte: day } }),
      verifiedUsers.countDocuments({ Guild: guild.id, VerifiedAt: { $gte: week } }),
    ]);

    return ui.present(interaction, ui.statsCard({ verified, forced, pending, blacklisted, last24h, lastWeek }));
  },

  async disable({ interaction, guild, config }) {
    if (!config) return respond(interaction, "error", "The system isn't set up.");

    await Promise.all([verifySchema.deleteOne({ Guild: guild.id }), verifyCodes.deleteMany({ Guild: guild.id })]);
    return respond(interaction, "success", "Verification removed and pending sessions cleared. Existing verified links were kept, so a later `/verify setup` picks them back up.");
  },
};