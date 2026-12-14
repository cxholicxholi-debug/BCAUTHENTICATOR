// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  ChannelType,
  MessageFlags,
  ContainerBuilder,
} = require("discord.js");

const customTypes = require("../../utils/ticketTypes");
const { TICKET_TYPES, MAX_TYPES, listTypes } = require("../../utils/ticketConfig");
const { refreshPanels } = require("../../utils/ticketPanels");
const { COLORS, text, divider, respond, V2 } = require("../../utils/ui");

const STYLE_CHOICES = [
  { name: "Blurple", value: "primary" },
  { name: "Grey", value: "secondary" },
  { name: "Green", value: "success" },
  { name: "Red", value: "danger" },
];
const STYLE_NAMES = Object.fromEntries(STYLE_CHOICES.map((c) => [c.value, c.name]));

/** Adds the settings both /ticket-option create and edit share. Everything here is optional. */
const withSettings = (sub) =>
  sub
    .addChannelOption((o) => o.setName("category").setDescription("Category the ticket channels are created in").addChannelTypes(ChannelType.GuildCategory))
    .addStringOption((o) => o.setName("emoji").setDescription("Emoji shown next to the name").setMaxLength(40))
    .addStringOption((o) => o.setName("color").setDescription("Hex colour of the ticket card, e.g. #5865F2").setMaxLength(7))
       .addStringOption((o) => o.setName("style").setDescription("Colour of the Open button on the panel").addChoices(...STYLE_CHOICES));

const nameOpt = (o) => o.setName("name").setDescription("Name of the ticket option").setMaxLength(40);
const descOpt = (o) => o.setName("description").setDescription("Short text shown on the panel").setMaxLength(120);
const roleOpt = (o) => o.setName("role").setDescription("Team that handles these tickets (pinged and given access)");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("ticket-option")
    .setDescription("Create and manage ticket options without touching the code")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) =>
      withSettings(
        s
          .setName("create")
          .setDescription("Add a new ticket option to the panel")
          .addStringOption((o) => nameOpt(o).setRequired(true))
          .addStringOption((o) => descOpt(o).setRequired(true))
          .addRoleOption((o) => roleOpt(o).setRequired(true))
      )
    )
    .addSubcommand((s) =>
      withSettings(
        s
          .setName("edit")
          .setDescription("Change a ticket option")
          .addStringOption((o) => o.setName("option").setDescription("Which option to edit").setAutocomplete(true).setRequired(true))
          .addStringOption(nameOpt)
          .addStringOption(descOpt)
          .addRoleOption(roleOpt)
          .addBooleanOption((o) => o.setName("no_category").setDescription("Remove its category (new tickets are created at the top)"))
      )
    )
    .addSubcommand((s) =>
      s
        .setName("delete")
        .setDescription("Remove a ticket option from the panel")
        .addStringOption((o) => o.setName("option").setDescription("Which option to delete").setAutocomplete(true).setRequired(true))
    )
    .addSubcommand((s) => s.setName("list").setDescription("Show every ticket option")),

  /** Suggests the options that can be edited or deleted while the admin types. */
  async autocomplete(interaction) {
    const typed = interaction.options.getFocused().toLowerCase();
    const choices = customTypes
      .active(interaction.guildId)
      .filter((t) => t.label.toLowerCase().includes(typed) || t.key.includes(typed))
      .slice(0, 25)
      .map((t) => ({ name: `${t.emoji} ${t.label}`.slice(0, 100), value: t.key }));

    await interaction.respond(choices);
  },

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    // Checked here as well as by Discord, because command permissions can be loosened in Server Settings > Integrations
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
      return respond(interaction, "error", "Only administrators can manage ticket options.");
    }

    const sub = interaction.options.getSubcommand();
    if (sub === "create") return create(interaction);
    if (sub === "edit") return edit(interaction);
    if (sub === "delete") return remove(interaction);
    return list(interaction);
  },
};

/* ---------- helpers ---------- */

function parseColor(input) {
  const m = String(input).trim().match(/^#?([0-9a-f]{6})$/i);
  return m ? { value: parseInt(m[1], 16) } : { error: "The colour must be a hex code like `#5865F2`." };
}

function roleProblem(role, guild) {
  if (role.id === guild.id) return "@everyone can't be the team role.";
  if (role.managed) return `${role} is managed by an integration, pick a normal role.`;
  return null;
}

function panelNote({ updated, total }) {
  if (!total) return "No ticket panel to update yet. Run `/send-ticket send` to post one.";
  return `Updated ${updated}/${total} ticket panel message${total === 1 ? "" : "s"}.`;
}

function optionCard(title, type, note) {
  return new ContainerBuilder()
    .setAccentColor(type.color)
    .addTextDisplayComponents(
      text(`## ${title}`),
      text(
        [
          `**Option** ${type.emoji} ${type.label}`,
          `**Description** ${type.description}`,
          `**Team role** <@&${type.roleId}>`,
          `**Category** ${type.categoryId ? `<#${type.categoryId}>` : "None (channels are created at the top)"}`,
          `**Button** ${STYLE_NAMES[type.style] ?? "Blurple"}`,
          `**ID** \`${type.key}\``,
        ].join("\n")
      )
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text(`-# ${note}`));
}

/* ---------- subcommands ---------- */

async function create(interaction) {
  const { guild, options } = interaction;
  const name = options.getString("name", true).trim();
  const key = customTypes.slugify(name);

  if (!key) return respond(interaction, "error", "The name needs at least one letter or number.");
  if (customTypes.RESERVED.has(key)) return respond(interaction, "error", "That name is used by a built-in ticket option. Pick a different one.");

  const existing = customTypes.find(key, { guildId: guild.id, includeDeleted: true });
  if (existing && !existing.deleted) {
    return respond(interaction, "error", `There's already an option called **${existing.label}**. Use \`/ticket-option edit\` to change it.`);
  }

  if (listTypes(guild.id).length >= MAX_TYPES) {
    return respond(interaction, "error", `A ticket panel can hold ${MAX_TYPES} options (Discord limits a message to 40 components). Delete one first.`);
  }

  const role = options.getRole("role", true);
  const problem = roleProblem(role, guild);
  if (problem) return respond(interaction, "error", problem);

  let color = 0x5865f2;
  if (options.getString("color")) {
    const parsed = parseColor(options.getString("color"));
    if (parsed.error) return respond(interaction, "error", parsed.error);
    color = parsed.value;
  }

  const type = await customTypes.create(guild.id, {
    key,
    label: name,
    description: options.getString("description", true).trim(),
    emoji: options.getString("emoji")?.trim() || "🎫",
    color,
    style: options.getString("style") ?? "primary",
    roleId: role.id,
    categoryId: options.getChannel("category")?.id ?? null,
    createdBy: interaction.user.id,
  });

  const panels = await refreshPanels(interaction.client, guild);
  return interaction.editReply({ components: [optionCard("✅ Ticket option created", type, panelNote(panels))], flags: V2, allowedMentions: { parse: [] } });
}

async function edit(interaction) {
  const { guild, options } = interaction;
  const key = options.getString("option", true);

  const current = customTypes.find(key, { guildId: guild.id });
  if (!current) return respond(interaction, "error", "I couldn't find that option. Pick one from the list that appears as you type.");

  const patch = {};
  const name = options.getString("name")?.trim();
  if (name) patch.label = name;
  if (options.getString("description")) patch.description = options.getString("description").trim();
  if (options.getString("emoji")) patch.emoji = options.getString("emoji").trim();
  if (options.getString("style")) patch.style = options.getString("style");

  if (options.getString("color")) {
    const parsed = parseColor(options.getString("color"));
    if (parsed.error) return respond(interaction, "error", parsed.error);
    patch.color = parsed.value;
  }

  const role = options.getRole("role");
  if (role) {
    const problem = roleProblem(role, guild);
    if (problem) return respond(interaction, "error", problem);
    patch.roleId = role.id;
  }

  if (options.getBoolean("no_category")) patch.categoryId = null;
  else if (options.getChannel("category")) patch.categoryId = options.getChannel("category").id;

  if (!Object.keys(patch).length) return respond(interaction, "warn", "You didn't choose anything to change.");

  const type = await customTypes.update(guild.id, key, patch);
  if (!type) return respond(interaction, "error", "That option was just deleted.");

  const panels = await refreshPanels(interaction.client, guild);
  const note = `${panelNote(panels)} Tickets that are already open keep their current settings.`;
  return interaction.editReply({ components: [optionCard("✏️ Ticket option updated", type, note)], flags: V2, allowedMentions: { parse: [] } });
}

async function remove(interaction) {
  const { guild } = interaction;
  const type = await customTypes.remove(guild.id, interaction.options.getString("option", true));
  if (!type) return respond(interaction, "error", "I couldn't find that option. Pick one from the list that appears as you type.");

  const panels = await refreshPanels(interaction.client, guild);
  return respond(
    interaction,
    "success",
    `Removed **${type.label}**. ${panelNote(panels)} Tickets that are already open can still be claimed and closed.`
  );
}

async function list(interaction) {
  const { guild } = interaction;
  const custom = customTypes.active(guild.id);

  const builtIn = Object.values(TICKET_TYPES).map(
    (t) => `🔒 ${t.emoji} **${t.label}** · ${t.roleId ? `<@&${t.roleId}>` : "no role set"} · ${t.categoryId ? `<#${t.categoryId}>` : "no category"}`
  );
  const mine = custom.map(
    (t) => `${t.emoji} **${t.label}** (\`${t.key}\`) · <@&${t.roleId}> · ${t.categoryId ? `<#${t.categoryId}>` : "no category"}${t.requireVerified ? "" : " · open to everyone"}`
  );

  const card = new ContainerBuilder()
    .setAccentColor(COLORS.brand)
    .addTextDisplayComponents(
      text("## 🎫 Ticket options"),
      text(`${listTypes(guild.id).length}/${MAX_TYPES} used`),
      text(`### Built-in\n${builtIn.join("\n")}\n-# Roles and categories for these are set in /settings > Tickets.`)
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text(`### Custom\n${mine.length ? mine.join("\n") : "None yet. Add one with `/ticket-option create`."}`));

  return interaction.editReply({ components: [card], flags: V2, allowedMentions: { parse: [] } });
}
