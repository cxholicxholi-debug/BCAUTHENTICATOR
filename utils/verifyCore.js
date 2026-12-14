const verifySchema = require("../schemas/verify");
const verifyCodes = require("../schemas/verifyCodes");
const verifiedUsers = require("../schemas/verifiedUsers");
const verifyBlacklist = require("../schemas/verifyBlacklist");
const verifyAudit = require("../schemas/verifyAudit");
const groupBinds = require("../schemas/groupBinds");
const roblox = require("./roblox");

/** Errors whose message is safe to show to the member. */
class VerifyError extends Error {}

const getConfig = (guildId) => verifySchema.findOne({ Guild: guildId });

/* ---------- small helpers ---------- */

const locks = new Set();

/** One operation per key at a time (stops double clicks racing each other). */
async function withLock(key, fn, onBusy) {
  if (locks.has(key)) return onBusy?.();
  locks.add(key);
  try {
    return await fn();
  } finally {
    locks.delete(key);
  }
}

const audit = (entry) => verifyAudit.create(entry).catch(() => null);

const isBlacklisted = (guildId, type, target) =>
  verifyBlacklist.exists({ Guild: guildId, Type: type, Target: String(target) });

function assignableError(guild, role) {
  const me = guild.members.me;
  if (role.managed || role.id === guild.id) return `${role} can't be assigned manually. Pick a normal role.`;
  if (role.position >= me.roles.highest.position) return `${role} is higher than or equal to my top role. Move my role above it.`;
  return null;
}

async function fetchRole(guild, id) {
  return guild.roles.cache.get(id) ?? (await guild.roles.fetch(id).catch(() => null));
}

/* ---------- nicknames ---------- */

const NICK_MAX = 32;
const usesRank = (template) => /\{rank\}/i.test(String(template ?? ""));

/**
 * Fills in a template. {rank} is shortened first if the result is over 32 characters,
 * so the username is never the part that gets cut.
 */
function formatNickname(template, { robloxName, displayName, discordName, rankName }) {
  const fill = (rank) =>
    String(template || "{roblox}")
      .replace(/\{roblox\}/gi, () => robloxName)
      .replace(/\{display\}/gi, () => displayName || robloxName)
      .replace(/\{discord\}/gi, () => discordName)
      .replace(/\{rank\}/gi, () => rank)
      .trim();

  let nick = fill(rankName ?? "");

  if (nick.length > NICK_MAX && rankName) {
    const keep = Math.max(1, rankName.length - (nick.length - NICK_MAX));
    nick = fill(rankName.slice(0, keep).trim());
  }

  return nick.slice(0, NICK_MAX).trim() || null;
}

/** Picks the no-rank template when {rank} is used but the member has no rank. */
function buildNick(config, { robloxName, displayName, discordName, rankName }) {
  const template =
    usesRank(config.NicknameTemplate) && !rankName
      ? config.NicknameNoRank || "{roblox}"
      : config.NicknameTemplate;

  return formatNickname(template, { robloxName, displayName, discordName, rankName });
}

/* ---------- group binds ---------- */

/** The only place that knows the binds schema's field names. */
async function loadBinds(guildId) {
  const doc = await groupBinds.findOne({ Guild: guildId }).lean();
  return (doc?.Binds ?? []).map((b) => ({
    groupId: Number(b.GroupId),
    min: b.MinRank,
    max: b.MaxRank ?? b.MinRank,
    roleIds: b.RoleIds ?? [],
  }));
}

/** Group the {rank} text comes from. */
const nicknameGroupOf = (config, binds) =>
  config.NicknameGroupId ?? config.GroupId ?? binds[0]?.groupId ?? null;

/** One Roblox call returns every group the user is in. null = unknown, so bind roles are skipped. */
async function fetchGroups(profileId, config, { required = false } = {}) {
  const binds = await loadBinds(config.Guild);
  if (!config.GroupId && !config.NicknameGroupId && !binds.length) return null;

  try {
    return await roblox.getGroupRoles(profileId);
  } catch (err) {
    if (required) throw err; // can't prove membership, so don't guess
    return null;
  }
}

/** { [groupId]: rank } for groups the user is in, or undefined when unknown. */
const ranksFrom = (groups) =>
  groups == null ? undefined : Object.fromEntries(groups.map((g) => [g.group.id, g.role.rank]));

/** { [groupId]: roleName } for groups the user is in, or undefined when unknown. */
const namesFrom = (groups) =>
  groups == null ? undefined : Object.fromEntries(groups.map((g) => [g.group.id, g.role.name]));

/** Rank in the single "required group" from /verify config, if one is set. */
const mainRank = (config, ranks) =>
  ranks && config.GroupId ? ranks[config.GroupId] ?? null : undefined;

/**
 * Rank name for the nickname: string = their role, null = not in the group,
 * undefined = unknown (Roblox call failed, so don't touch the nickname).
 */
async function rankNameFrom(config, groups) {
  if (groups == null) return undefined;
  const source = nicknameGroupOf(config, await loadBinds(config.Guild));
  if (!source) return null;
  return groups.find((g) => g.group.id === source)?.role.name ?? null;
}

/** Same lookup from a stored snapshot (used on rejoin and unlink, no Roblox calls). */
async function storedRankName(config, record) {
  const source = nicknameGroupOf(config, await loadBinds(config.Guild));
  return (record.Groups ?? []).find((g) => g.GroupId === source)?.RankName ?? null;
}

/* ---------- requirement checks ---------- */

/**
 * Everything a Roblox account must satisfy before it can be linked.
 * Returns the problems (shown to the member) plus the data we fetched on the way.
 */
async function evaluate({ guild, config, discordId, profile }) {
  const problems = [];

  if (await isBlacklisted(guild.id, "discord", discordId)) {
    problems.push("Your Discord account is blocked from verifying in this server.");
  }
  if (await isBlacklisted(guild.id, "roblox", profile.id)) {
    problems.push("That Roblox account is blocked from verifying in this server.");
  }
  if (profile.isBanned) {
    problems.push("That Roblox account is banned.");
  }

  const age = roblox.accountAgeDays(profile.created);
  if (config.MinAccountAgeDays > 0 && age < config.MinAccountAgeDays) {
    problems.push(
      `Your Roblox account must be at least **${config.MinAccountAgeDays} days** old. Yours is **${age}** day${age === 1 ? "" : "s"} old.`
    );
  }

  const linked = await verifiedUsers.exists({
    Guild: guild.id,
    RobloxId: profile.id,
    User: { $ne: discordId },
  });
  if (linked) problems.push("That Roblox account is already linked to another member.");

  const groups = await fetchGroups(profile.id, config, { required: config.GroupRequired });
  const membership = config.GroupId ? groups?.find((g) => g.group.id === config.GroupId) ?? null : null;

  if (config.GroupRequired && !membership) {
    problems.push(
      `You must be a member of **[${config.GroupName ?? "the required Roblox group"}](https://www.roblox.com/groups/${config.GroupId})** to verify.`
    );
  }

  return { problems, age, groups, membership };
}

/* ---------- roles ---------- */

/**
 * Brings a member's roles in line with their verified state and the group binds.
 * ranks: { [groupId]: rank }, or undefined = unknown (bind roles are left untouched)
 * names: { [groupId]: roleName }, stored in the snapshot for the {rank} nickname
 */
async function applyRoles({ guild, member, config, ranks, names = {} }) {
  const result = { added: [], removed: [], failed: [], snapshot: null };
  const binds = await loadBinds(guild.id);

  const add = new Set([config.Role]);
  const remove = new Set();
  if (config.UnverifiedRole) remove.add(config.UnverifiedRole);

  if (ranks !== undefined) {
    for (const b of binds) {
      const rank = ranks[b.groupId];
      const earned = rank !== undefined && rank >= b.min && rank <= b.max;
      for (const id of b.roleIds) (earned ? add : remove).add(id);
    }

    const relevant = new Set(binds.map((b) => b.groupId));
    if (config.GroupId) relevant.add(config.GroupId);
    const nickGroup = nicknameGroupOf(config, binds);
    if (nickGroup) relevant.add(nickGroup);

    result.snapshot = [...relevant]
      .filter((id) => ranks[id] !== undefined)
      .map((id) => ({ GroupId: id, Rank: ranks[id], RankName: names[id] ?? null }));
  }

  // A role earned through any bind wins over another bind that doesn't grant it
  for (const id of add) remove.delete(id);

  for (const id of add) {
    if (member.roles.cache.has(id)) continue;
    const role = await fetchRole(guild, id);
    if (!role || assignableError(guild, role)) {
      result.failed.push(id);
      continue;
    }
    await member.roles
      .add(role, "Roblox verification")
      .then(() => result.added.push(id))
      .catch(() => result.failed.push(id));
  }

  for (const id of remove) {
    if (!member.roles.cache.has(id)) continue;
    await member.roles
      .remove(id, "Roblox verification")
      .then(() => result.removed.push(id))
      .catch(() => result.failed.push(id));
  }

  return result;
}

/* ---------- link / unlink / sync / restore ---------- */

async function linkMember({ guild, member, config, profile, groups = null, method = "bio", actorId = null }) {
  const ranks = ranksFrom(groups);
  const roles = await applyRoles({ guild, member, config, ranks, names: namesFrom(groups) });

  // The main role is the point of verifying, so don't record a link without it
  if (roles.failed.includes(config.Role)) {
    throw new VerifyError(
      "I couldn't give the verified role. Ask an admin to check my permissions and role order."
    );
  }

  const rankName = await rankNameFrom(config, groups);
  const nick = buildNick(config, {
    robloxName: profile.name,
    displayName: profile.displayName,
    discordName: member.user.username,
    rankName: rankName ?? null,
  });
  const nicknameSet = nick
    ? await member.setNickname(nick, "Roblox verification").then(() => true).catch(() => false)
    : false;

  const rank = mainRank(config, ranks);
  const fields = {
    Guild: guild.id,
    User: member.id,
    RobloxId: profile.id,
    Username: profile.name,
    DisplayName: profile.displayName ?? null,
    Method: method,
    VerifiedBy: actorId,
    VerifiedAt: new Date(),
    SyncedAt: new Date(),
  };
  if (roles.snapshot) fields.Groups = roles.snapshot;
  if (rank !== undefined) fields.Rank = rank;

  await verifiedUsers.findOneAndUpdate({ Guild: guild.id, User: member.id }, fields, { upsert: true });

  await audit({
    Guild: guild.id,
    Action: method === "force" ? "force" : "verify",
    User: member.id,
    RobloxId: profile.id,
    Actor: actorId,
    Detail: profile.name,
  });

  return { roles, nicknameSet, rank: rank ?? null };
}

async function unlinkMember({ guild, userId, member, config, actorId = null, reason = null }) {
  const record = await verifiedUsers.findOneAndDelete({ Guild: guild.id, User: userId });
  await verifyCodes.deleteOne({ Guild: guild.id, User: userId });

  if (member) {
    const binds = await loadBinds(guild.id);
    const ids = [config.Role, ...binds.flatMap((b) => b.roleIds)];

    for (const id of new Set(ids)) {
      if (member.roles.cache.has(id)) {
        await member.roles.remove(id, "Roblox verification removed").catch(() => {});
      }
    }
    if (config.UnverifiedRole && !member.roles.cache.has(config.UnverifiedRole)) {
      await member.roles.add(config.UnverifiedRole, "Roblox verification removed").catch(() => {});
    }

    // Only reset the nickname if it's still the one we set
    if (record) {
      const ours = buildNick(config, {
        robloxName: record.Username,
        displayName: record.DisplayName,
        discordName: member.user.username,
        rankName: await storedRankName(config, record),
      });
      if (member.nickname && member.nickname === ours) {
        await member.setNickname(null, "Roblox verification removed").catch(() => {});
      }
    }
  }

  await audit({
    Guild: guild.id,
    Action: "unlink",
    User: userId,
    RobloxId: record?.RobloxId ?? null,
    Actor: actorId,
    Detail: reason,
  });

  return record;
}

/** Re-reads the member's Roblox profile and groups, then fixes roles and nickname from the binds. */
async function syncMember({ guild, member, config, actorId = null }) {
  const record = await verifiedUsers.findOne({ Guild: guild.id, User: member.id });
  if (!record) throw new VerifyError("That member isn't verified.");

  const profile = await roblox.getUserById(record.RobloxId);
  if (!profile) throw new VerifyError("Their Roblox account no longer exists.");

  const groups = await fetchGroups(profile.id, config, { required: config.GroupRequired });
  const ranks = ranksFrom(groups);
  const roles = await applyRoles({ guild, member, config, ranks, names: namesFrom(groups) });

  const usernameChanged = record.Username !== profile.name ? { from: record.Username, to: profile.name } : null;

  // Rank changes matter too now, so the nickname is recomputed on every sync.
  // If Roblox gave us no group data and the template needs a rank, leave it alone.
  const rankName = await rankNameFrom(config, groups);
  const canJudgeNickname = rankName !== undefined || !usesRank(config.NicknameTemplate);
  let nickname = null;

  if (canJudgeNickname) {
    const nick = buildNick(config, {
      robloxName: profile.name,
      displayName: profile.displayName,
      discordName: member.user.username,
      rankName: rankName ?? null,
    });
    if (nick && member.nickname !== nick) {
      const ok = await member.setNickname(nick, "Roblox verification sync").then(() => true).catch(() => false);
      if (ok) nickname = nick;
    }
  }

  const rank = mainRank(config, ranks);
  record.Username = profile.name;
  record.DisplayName = profile.displayName ?? null;
  if (rank !== undefined) record.Rank = rank;
  if (roles.snapshot) record.Groups = roles.snapshot;
  record.SyncedAt = new Date();
  await record.save();

  await audit({
    Guild: guild.id,
    Action: "sync",
    User: member.id,
    RobloxId: profile.id,
    Actor: actorId,
    Detail: `+${roles.added.length} -${roles.removed.length}`,
  });

  return {
    profile,
    roles,
    rank: rank ?? null,
    usernameChanged,
    nickname, // the new nickname if it changed, otherwise null
    outsideRequiredGroup: Boolean(
      config.GroupRequired && config.GroupId && ranks && ranks[config.GroupId] === undefined
    ),
  };
}

/**
 * New member joined. Restore a previous verification from stored data (no Roblox calls,
 * so a raid can't rate limit us), otherwise hand out the unverified role.
 * Returns the restored record, or null.
 */
async function handleJoin(member, config) {
  const { guild } = member;

  if (config.AutoRestore) {
    const record = await verifiedUsers.findOne({ Guild: guild.id, User: member.id });
    const blocked =
      record &&
      ((await isBlacklisted(guild.id, "discord", member.id)) ||
        (await isBlacklisted(guild.id, "roblox", record.RobloxId)));

    if (record && !blocked) {
      const ranks = Object.fromEntries((record.Groups ?? []).map((g) => [g.GroupId, g.Rank]));
      const names = Object.fromEntries((record.Groups ?? []).map((g) => [g.GroupId, g.RankName]));
      const roles = await applyRoles({ guild, member, config, ranks, names });

      if (!roles.failed.includes(config.Role)) {
        const nick = buildNick(config, {
          robloxName: record.Username,
          displayName: record.DisplayName,
          discordName: member.user.username,
          rankName: await storedRankName(config, record),
        });
        if (nick) await member.setNickname(nick, "Roblox verification restored").catch(() => {});

        await audit({
          Guild: guild.id,
          Action: "restore",
          User: member.id,
          RobloxId: record.RobloxId,
          Detail: record.Username,
        });
        return record;
      }
    }
  }

  if (config.UnverifiedRole) {
    await member.roles.add(config.UnverifiedRole, "New member, not verified").catch(() => {});
  }
  return null;
}

module.exports = {
  VerifyError,
  getConfig,
  withLock,
  audit,
  isBlacklisted,
  assignableError,
  loadBinds,
  fetchGroups,
  evaluate,
  linkMember,
  unlinkMember,
  syncMember,
  handleJoin,
};