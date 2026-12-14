// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  MessageFlags,
} = require("discord.js");

const warningSchema = require("../../schemas/warnSchema");
const { COLORS, respond, V2 } = require("../../utils/ui");
const { hierarchyError, modCard, sendModLog } = require("../../utils/guards");

const MAX_LISTED = 15;
const short = (value, max) => (String(value).length > max ? `${String(value).slice(0, max - 1)}…` : String(value));
const stamp = (ms, style = "f") => `<t:${Math.floor(ms / 1000)}:${style}>`;

const userOption = (o, description = "The user", required = true) =>
  o.setName("user").setDescription(description).setRequired(required);
const idOption = (o) => o.setName("warn-id").setDescription("The warn ID, e.g. BC1").setRequired(true);

module.exports = {
  data: new SlashCommandBuilder()
    .setName("warn")
    .setDescription("Warn command")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((c) =>
      c
        .setName("create")
        .setDescription("Create a warn")
        .addUserOption((o) => userOption(o, "The user you want to warn"))
        .addStringOption((o) => o.setName("reason").setDescription("The reason for the warn").setRequired(true).setMaxLength(500))
    )
    .addSubcommand((c) =>
      c
        .setName("list")
        .setDescription("Get a list of a user's warns")
        .addUserOption((o) => userOption(o, "The user you want to see the warns of", false))
    )
    .addSubcommand((c) =>
      c.setName("info").setDescription("Get info about a warn").addUserOption((o) => userOption(o)).addStringOption(idOption)
    )
    .addSubcommand((c) =>
      c
        .setName("edit")
        .setDescription("Edit a warn")
        .addUserOption((o) => userOption(o))
        .addStringOption(idOption)
        .addStringOption((o) => o.setName("reason").setDescription("New reason").setRequired(true).setMaxLength(500))
    )
    .addSubcommand((c) => c.setName("clear").setDescription("Clear all warns of a user").addUserOption((o) => userOption(o)))
    .addSubcommand((c) =>
      c.setName("remove").setDescription("Remove a user's warn").addUserOption((o) => userOption(o)).addStringOption(idOption)
    ),

  async execute(interaction) {
    // Checked here as well as by Discord, because command permissions can be loosened in Server Settings > Integrations
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers)) {
      return respond(interaction, "error", "You don't have permission to do this!");
    }

    const { options } = interaction;
    const sub = options.getSubcommand();
    const target = options.getUser("user") ?? (sub === "list" ? interaction.user : null);

    switch (sub) {
      case "create": return addWarn(interaction, target, options.getString("reason", true));
      case "list": return listWarns(interaction, target);
      case "info": return warnInfo(interaction, target, options.getString("warn-id", true));
      case "edit": return editWarn(interaction, target, options.getString("warn-id", true), options.getString("reason", true));
      case "clear": return clearWarns(interaction, target);
      case "remove": return removeWarn(interaction, target, options.getString("warn-id", true));
    }
  },
};

const find = (guildId, userId) => warningSchema.findOne({ GuildID: guildId, UserID: userId });
const findWarn = (data, id) => data?.Content.find((w) => w.WarnID.toLowerCase() === id.trim().toLowerCase());

const reply = (interaction, card, extra = {}) =>
  interaction.reply({ components: [card], flags: V2, allowedMentions: { parse: [] }, ...extra });

const log = (interaction, title, color, lines, reason) =>
  sendModLog(
    interaction.client,
    modCard({
      title,
      color,
      lines: [...lines, `**Moderator** ${interaction.user} (\`${interaction.user.id}\`)`],
      reason,
      footer: stamp(Date.now(), "F"),
    })
  );

async function addWarn(interaction, target, reason) {
  const { guild } = interaction;

  if (target.bot) return respond(interaction, "error", "You can't warn a bot.");

  const member = await guild.members.fetch(target.id).catch(() => null);
  if (member) {
    const problem = hierarchyError({ guild, member: interaction.member, target: member });
    if (problem) return respond(interaction, "error", problem);
  }

  // The increment is atomic, so two moderators warning at the same moment can never get the same ID
  const counted = await warningSchema.findOneAndUpdate(
    { GuildID: guild.id, UserID: target.id },
    { $inc: { WarnCount: 1 }, $set: { UserTag: target.tag } },
    { new: true, upsert: true }
  );
  const warnID = `BC${counted.WarnCount}`;

  await warningSchema.updateOne(
    { _id: counted._id },
    {
      $push: {
        Content: { ExecuterId: interaction.user.id, ExecuterTag: interaction.user.tag, Reason: reason, WarnID: warnID, Timestamp: Date.now() },
      },
    }
  );

  await reply(
    interaction,
    modCard({
      title: "⚠️ Warn issued",
      color: COLORS.warn,
      lines: [`**User** ${target}`, `**Warn ID** \`${warnID}\``],
      reason,
    })
  );

  // Let the user know (best effort, their DMs may be closed)
  await target
    .send({
      components: [modCard({ title: "⚠️ You have been warned", color: COLORS.warn, lines: [`**Server** ${guild.name}`, `**Warn ID** \`${warnID}\``], reason })],
      flags: V2,
    })
    .catch(() => {});

  await log(interaction, "⚠️ Warn Issued", COLORS.warn, [`**User** ${target} (\`${target.id}\`)`, `**Warn ID** \`${warnID}\``], reason);
}

async function listWarns(interaction, target) {
  const data = await find(interaction.guildId, target.id);

  if (!data?.Content.length) {
    return reply(interaction, modCard({ title: "No warnings", color: COLORS.brand, lines: [`${target} has no warnings.`] }), { flags: V2 | MessageFlags.Ephemeral });
  }

  // Newest first, capped so the message stays inside Discord's size limit
  const warns = [...data.Content].reverse();
  const lines = warns.slice(0, MAX_LISTED).map((w) => `\`${w.WarnID}\` · ${stamp(w.Timestamp, "d")} · ${short(w.Reason, 120)}`);
  if (warns.length > MAX_LISTED) lines.push(`*…and ${warns.length - MAX_LISTED} older warning(s). Use \`/warn info\` for details.*`);

  return reply(
    interaction,
    modCard({ title: `Warnings for ${target.username}`, color: COLORS.brand, lines: [`**Total** ${warns.length}`, "", ...lines] }),
    { flags: V2 | MessageFlags.Ephemeral }
  );
}

async function warnInfo(interaction, target, warnId) {
  const warn = findWarn(await find(interaction.guildId, target.id), warnId);
  if (!warn) return respond(interaction, "error", `Warn **${warnId}** wasn't found for ${target}.`);

  const lines = [`**User** ${target}`, `**By** ${warn.ExecuterTag}`, `**Date** ${stamp(warn.Timestamp)}`];
  if (warn.Edits?.length) lines.push(`**Edited** ${warn.Edits.length} time(s), last by ${warn.Edits.at(-1).EditedByExecuterTag}`);

  return reply(interaction, modCard({ title: `Warn ${warn.WarnID}`, color: COLORS.brand, lines, reason: warn.Reason }), { flags: V2 | MessageFlags.Ephemeral });
}

async function editWarn(interaction, target, warnId, newReason) {
  const data = await find(interaction.guildId, target.id);
  const warn = findWarn(data, warnId);
  if (!warn) return respond(interaction, "error", `Warn **${warnId}** wasn't found for ${target}.`);

  const oldReason = warn.Reason;
  warn.Reason = newReason;
  // These names match the schema (the old code wrote different names, so the edit history was silently dropped)
  warn.Edits.push({
    EditedByExecuterId: interaction.user.id,
    EditedByExecuterTag: interaction.user.tag,
    OldReason: oldReason,
    NewReason: newReason,
    EditTimestamp: Date.now(),
  });
  await data.save();

  await reply(interaction, modCard({ title: "✏️ Warn updated", color: COLORS.success, lines: [`**User** ${target}`, `**Warn ID** \`${warn.WarnID}\``, `**Old** ${short(oldReason, 200)}`], reason: newReason }));
  await log(interaction, "✏️ Warn Edited", COLORS.warn, [`**User** ${target} (\`${target.id}\`)`, `**Warn ID** \`${warn.WarnID}\``, `**Old** ${short(oldReason, 200)}`], newReason);
}

async function removeWarn(interaction, target, warnId) {
  const data = await find(interaction.guildId, target.id);
  const warn = findWarn(data, warnId);
  if (!warn) return respond(interaction, "error", `Warn **${warnId}** wasn't found for ${target}.`);

  const removed = warn.WarnID;
  data.Content.pull(warn._id);
  await data.save();

  await reply(interaction, modCard({ title: "🗑️ Warn removed", color: COLORS.success, lines: [`**User** ${target}`, `**Warn ID** \`${removed}\``] }));
  await log(interaction, "🗑️ Warn Removed", COLORS.warn, [`**User** ${target} (\`${target.id}\`)`, `**Warn ID** \`${removed}\``]);
}

async function clearWarns(interaction, target) {
  const { deletedCount } = await warningSchema.deleteOne({ GuildID: interaction.guildId, UserID: target.id });
  if (!deletedCount) return respond(interaction, "info", `${target} has no warnings to clear.`);

  await reply(interaction, modCard({ title: "🧹 Warnings cleared", color: COLORS.success, lines: [`${target} now has 0 warnings.`] }));
  await log(interaction, "🧹 Warnings Cleared", COLORS.warn, [`**User** ${target} (\`${target.id}\`)`]);
}
