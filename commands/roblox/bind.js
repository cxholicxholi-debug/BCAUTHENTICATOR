// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  MessageFlags,
} = require("discord.js");

const bindSchema = require("../../schemas/groupBinds");
const { getGroup, rangeLabel, bindViewCard, clearConfirmCard } = require("../../utils/bindUi");
const { isAdmin } = require("../../utils/guards");
const { respond, notice, V2 } = require("../../utils/ui");

const roleOption = (o, name, required) => o.setName(name).setDescription("A Discord role to give").setRequired(required);

function parseRank(input) {
  const m = String(input).trim().match(/^(\d{1,3})(?:\s*-\s*(\d{1,3}))?$/);
  if (!m) return { error: "Use a rank like `1` or a range like `1-255`." };

  const min = Number(m[1]);
  const max = m[2] === undefined ? min : Number(m[2]);
  if (min < 1 || max > 255 || min > max) return { error: "Ranks must be between 1 and 255, and the range must go from low to high." };
  return { min, max };
}

/** Why `role` can't be bound by this member, or null. Stops anyone binding a role they couldn't give themselves. */
function roleProblem(role, guild, executor) {
  if (role.id === guild.id) return "@everyone can't be bound.";
  if (role.managed) return `${role} is managed by an integration.`;
  if (executor.id !== guild.ownerId && role.comparePositionTo(executor.roles.highest) >= 0) {
    return `${role} is equal to or above your highest role.`;
  }
  if (role.permissions.has(PermissionFlagsBits.Administrator) && !isAdmin(executor)) {
    return `${role} has the Administrator permission, so only administrators can bind it.`;
  }
  if (!role.editable) return `${role} is above my highest role, so I couldn't assign it.`;
  return null;
}

module.exports = {
  maintenance: true,
  data: new SlashCommandBuilder()
    .setName("bind")
    .setDescription("Manage Roblox rank → Discord role binds")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((cmd) =>
      cmd
        .setName("add")
        .setDescription("Add rank or rank range bind")
        .addStringOption((o) => o.setName("group").setDescription("Roblox Group ID").setRequired(true))
        .addStringOption((o) => o.setName("rank").setDescription("Rank or range (1 or 1-255)").setRequired(true))
        .addRoleOption((o) => roleOption(o, "role", true))
        .addRoleOption((o) => roleOption(o, "role2", false))
        .addRoleOption((o) => roleOption(o, "role3", false))
    )
    .addSubcommand((cmd) =>
      cmd
        .setName("remove")
        .setDescription("Remove a bind")
        .addStringOption((o) => o.setName("rank").setDescription("Rank or range").setRequired(true))
        .addStringOption((o) => o.setName("group").setDescription("Roblox Group ID (needed if several groups use that rank)"))
    )
    .addSubcommand((cmd) => cmd.setName("view").setDescription("View all binds grouped by group"))
    .addSubcommand((cmd) => cmd.setName("clear").setDescription("Clear all binds")),

  async execute(interaction) {
    // Checked here as well as by Discord, because command permissions can be loosened in Server Settings > Integrations.
    // Binds control who gets which roles through /update, so this must never be open to everyone.
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles)) {
      return respond(interaction, "error", "You need the Manage Roles permission to manage binds.");
    }

    const sub = interaction.options.getSubcommand();
    if (sub === "add") return addBind(interaction);
    if (sub === "remove") return removeBind(interaction);
    if (sub === "view") return viewBinds(interaction);
    return clearBinds(interaction);
  },
};

async function addBind(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const { guild, member, options } = interaction;
  const groupId = options.getString("group", true).trim();
  if (!/^\d{1,12}$/.test(groupId)) return respond(interaction, "error", "A Roblox group ID is only digits.");

  const parsed = parseRank(options.getString("rank", true));
  if (parsed.error) return respond(interaction, "error", parsed.error);

  const roles = [...new Map(["role", "role2", "role3"].map((n) => options.getRole(n)).filter(Boolean).map((r) => [r.id, r])).values()];

  const problems = roles.map((r) => roleProblem(r, guild, member)).filter(Boolean);
  if (problems.length) return respond(interaction, "error", problems.join("\n"));

  let group;
  try {
    group = await getGroup(groupId);
  } catch {
    return respond(interaction, "error", "I couldn't reach Roblox to check that group. Try again in a moment.");
  }
  if (!group) return respond(interaction, "error", `Roblox group **${groupId}** doesn't exist.`);

  const data = (await bindSchema.findOne({ Guild: guild.id })) ?? new bindSchema({ Guild: guild.id, Binds: [] });
  const ids = roles.map((r) => r.id);

  // Same group and rank range: add to the existing bind instead of creating a duplicate
  const existing = data.Binds.find((b) => b.GroupId === groupId && b.MinRank === parsed.min && b.MaxRank === parsed.max);
  if (existing) existing.RoleIds = [...new Set([...existing.RoleIds, ...ids])];
  else data.Binds.push({ GroupId: groupId, MinRank: parsed.min, MaxRank: parsed.max, RoleIds: ids });
  await data.save();

  return interaction.editReply({
    components: [notice("success", `Bound ${roles.join(" ")} to rank **${rangeLabel({ MinRank: parsed.min, MaxRank: parsed.max })}** in **${group.name}**.`)],
    flags: V2,
    allowedMentions: { parse: [] },
  });
}

async function removeBind(interaction) {
  const parsed = parseRank(interaction.options.getString("rank", true));
  if (parsed.error) return respond(interaction, "error", parsed.error);

  const groupId = interaction.options.getString("group")?.trim();
  const data = await bindSchema.findOne({ Guild: interaction.guildId });

  // The old command ignored the group and removed that rank from EVERY group
  const matches = (data?.Binds ?? []).filter(
    (b) => b.MinRank === parsed.min && b.MaxRank === parsed.max && (!groupId || b.GroupId === groupId)
  );

  if (!matches.length) return respond(interaction, "error", "Bind not found.");

  const groupsHit = new Set(matches.map((b) => b.GroupId));
  if (groupsHit.size > 1) {
    return respond(interaction, "warn", `That rank is bound in ${groupsHit.size} groups (${[...groupsHit].join(", ")}). Add the \`group\` option to pick one.`);
  }

  data.Binds = data.Binds.filter((b) => !matches.includes(b));
  await data.save();

  return respond(interaction, "success", `Bind removed for rank **${rangeLabel(matches[0])}** in group \`${matches[0].GroupId}\`.`);
}

async function viewBinds(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const card = await bindViewCard(interaction.guildId, 0);
  if (!card) return respond(interaction, "info", "No binds set.");

  return interaction.editReply({ components: [card], flags: V2, allowedMentions: { parse: [] } });
}

async function clearBinds(interaction) {
  const data = await bindSchema.findOne({ Guild: interaction.guildId });
  if (!data?.Binds.length) return respond(interaction, "info", "No binds exist for this server.");

  return interaction.reply({
    components: [clearConfirmCard(data.Binds.length)],
    flags: MessageFlags.Ephemeral | V2,
  });
}
