// discord.js v14.19+ (Components V2)
const {
  ContainerBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  RoleSelectMenuBuilder,
  ChannelSelectMenuBuilder,
  UserSelectMenuBuilder,
  ModalBuilder,
  LabelBuilder,
  TextInputBuilder,
  TextInputStyle,
  SeparatorSpacingSize,
} = require("discord.js");

const { COLORS, text, divider } = require("./ui");
const { REGISTRY } = require("./settingsRegistry");
const { get, isSet } = require("./settings");

/* ---------- value display ---------- */

/** Roles and channels render as @Name / #name mentions, and anything deleted is flagged. */
function formatValue(field, value, guild) {
  if (!isSet(value)) return "*Not set*";

  switch (field.type) {
    case "role":
      return guild.roles.cache.has(value) ? `<@&${value}>` : "That role no longer exists";
    case "roles":
      return [].concat(value).map((id) => (guild.roles.cache.has(id) ? `<@&${id}>` : "deleted role")).join(" ");
    case "channel":
      return guild.channels.cache.has(value) ? `<#${value}>` : "That channel no longer exists";
    case "user":
      return `<@${value}>`;
    default: // number, text
      return `\`${String(value).slice(0, 120)}\``;
  }
}

const backButton = (target) =>
  new ButtonBuilder().setCustomId(`settings_btn:back:${target}`).setLabel("Back").setStyle(ButtonStyle.Secondary);

const flashText = (flash) => (flash ? [text(flash)] : []);

/* ---------- views ---------- */

function homeCard(guild, { flash } = {}) {
  const entries = Object.entries(REGISTRY);

  const lines = entries.map(([key, cat]) => {
    const keys = Object.keys(cat.fields);
    const done = keys.filter((k) => isSet(get(key, k, guild.id))).length;
    return `**${cat.label}** · ${done}/${keys.length} set`;
  });

  const menu = new StringSelectMenuBuilder()
    .setCustomId("settings_pick:home")
    .setPlaceholder("Choose a category…")
    .addOptions(
      entries.map(([key, cat]) =>
        new StringSelectMenuOptionBuilder().setLabel(cat.label).setDescription(cat.description.slice(0, 100)).setValue(key)
      )
    );

  return new ContainerBuilder()
    .setAccentColor(COLORS.brand)
    .addTextDisplayComponents(
      text("## Bot Settings"),
      text("Pick a category to change its roles, channels and options. Changes apply instantly."),
      ...flashText(flash)
    )
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(text(lines.join("\n")))
    .addSeparatorComponents(divider())
    .addActionRowComponents(new ActionRowBuilder().addComponents(menu))
    .addTextDisplayComponents(text("-# Roles and channels are picked by name · Administrators only"));
}

function categoryCard(guild, catKey, { flash } = {}) {
  const cat = REGISTRY[catKey];

  const lines = Object.entries(cat.fields).map(
    ([key, f]) => `**${f.label}**\n${formatValue(f, get(catKey, key, guild.id), guild)}`
  );

  const menu = new StringSelectMenuBuilder()
    .setCustomId(`settings_pick:${catKey}`)
    .setPlaceholder("Edit a setting…")
    .addOptions(
      Object.entries(cat.fields).map(([key, f]) =>
        new StringSelectMenuOptionBuilder().setLabel(f.label).setDescription(f.description.slice(0, 100)).setValue(key)
      )
    );

  return new ContainerBuilder()
    .setAccentColor(COLORS.brand)
    .addTextDisplayComponents(text(`## ${cat.label}`), ...flashText(flash))
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(text(lines.join("\n\n")))
    .addSeparatorComponents(divider())
    .addActionRowComponents(new ActionRowBuilder().addComponents(menu))
    .addActionRowComponents(new ActionRowBuilder().addComponents(backButton("home")));
}

/** The editor for role/channel/user fields: a native picker that lists things by name. */
function picker(field, customId, current, guild) {
  if (field.type === "role" || field.type === "roles") {
    const multi = field.type === "roles";
    const menu = new RoleSelectMenuBuilder()
      .setCustomId(customId)
      .setPlaceholder(multi ? "Pick one or more roles" : "Pick a role")
      .setMinValues(1)
      .setMaxValues(multi ? 10 : 1);

    const ids = [].concat(current ?? []).filter((id) => guild.roles.cache.has(id)).slice(0, multi ? 10 : 1);
    if (ids.length) menu.setDefaultRoles(...ids);
    return menu;
  }

  if (field.type === "channel") {
    const menu = new ChannelSelectMenuBuilder()
      .setCustomId(customId)
      .setPlaceholder("Pick a channel")
      .setChannelTypes(...field.channelTypes);

    if (isSet(current) && guild.channels.cache.has(current)) menu.setDefaultChannels(current);
    return menu;
  }

  const menu = new UserSelectMenuBuilder().setCustomId(customId).setPlaceholder("Pick a member");
  if (isSet(current)) menu.setDefaultUsers(current);
  return menu;
}

function fieldCard(guild, catKey, fieldKey) {
  const cat = REGISTRY[catKey];
  const field = cat.fields[fieldKey];
  const current = get(catKey, fieldKey, guild.id);

  const buttons = [backButton(catKey)];
  if (isSet(current)) {
    buttons.push(
      new ButtonBuilder().setCustomId(`settings_btn:clear:${catKey}:${fieldKey}`).setLabel("Clear").setStyle(ButtonStyle.Danger)
    );
  }

  return new ContainerBuilder()
    .setAccentColor(COLORS.brand)
    .addTextDisplayComponents(
      text(`## ${cat.label} · ${field.label}`),
      text(`${field.description}\n\n**Current:** ${formatValue(field, current, guild)}`)
    )
    .addSeparatorComponents(divider())
    .addActionRowComponents(new ActionRowBuilder().addComponents(picker(field, `settings_set:${catKey}:${fieldKey}`, current, guild)))
    .addActionRowComponents(new ActionRowBuilder().addComponents(...buttons));
}

/** Text and number fields are typed in a modal instead. */
function buildSettingModal(catKey, fieldKey, current) {
  const field = REGISTRY[catKey].fields[fieldKey];

  const input = new TextInputBuilder()
    .setCustomId("value")
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(field.type === "number" ? 6 : field.max ?? 100);
  if (isSet(current)) input.setValue(String(current));

  const hint = field.type === "number" ? `Whole number from ${field.min ?? 0} to ${field.max}` : field.description;

  return new ModalBuilder()
    .setCustomId(`settings_modal:${catKey}:${fieldKey}`)
    .setTitle(`${REGISTRY[catKey].label}: ${field.label}`.slice(0, 45))
    .addLabelComponents(new LabelBuilder().setLabel(field.label.slice(0, 45)).setDescription(hint.slice(0, 100)).setTextInputComponent(input));
}

module.exports = { homeCard, categoryCard, fieldCard, buildSettingModal };