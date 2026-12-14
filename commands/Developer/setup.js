// discord.js v14.19+ (Components V2)
const { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType, ContainerBuilder, SeparatorSpacingSize } = require("discord.js");

const { REGISTRY } = require("../../utils/settingsRegistry");
const { get, isSet } = require("../../utils/settings");
const { getRobloxCreds } = require("../../utils/robloxCreds");
const { verifyRoles } = require("../../utils/verifyRoles");
const { serverName } = require("../../utils/brand");
const { COLORS, text, divider, EPHEMERAL_V2 } = require("../../utils/ui");

// The few things that must be set for a feature to work at all
const ESSENTIAL = {
  gameBan: ["staffRoleId"],
  tickets: ["staffRoleId"],
  moderation: ["logChannelId"],
  roblox: ["universeId"],
};

module.exports = {
  admin: true,

  data: new SlashCommandBuilder()
    .setName("setup")
    .setDescription("See what is set up in this server and what is still missing")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const { guild } = interaction;
    const roblox = getRobloxCreds(guild.id);
    const verify = await verifyRoles(guild.id);

    const lines = [];
    let missingEssential = 0;

    for (const [key, cat] of Object.entries(REGISTRY)) {
      const keys = Object.keys(cat.fields);
      const done = keys.filter((k) => isSet(get(key, k, guild.id))).length;
      const missing = (ESSENTIAL[key] ?? []).filter((k) => !isSet(get(key, k, guild.id)));
      missingEssential += missing.length;

      const icon = done === keys.length ? "✅" : missing.length ? "❌" : "⚪";
      lines.push(`${icon} ${cat.emoji} **${cat.label}** · ${done}/${keys.length}${missing.length ? ` · needs ${missing.map((k) => cat.fields[k].label).join(", ")}` : ""}`);
    }

    const extras = [
      `${roblox.apiKey ? "✅" : "❌"} 🔑 **Roblox API key** ${roblox.apiKey ? "saved" : "missing, run `/set-api-key`"}`,
      `${verify.enabled ? "✅" : "⚪"} 🔗 **Verification** ${verify.enabled ? "on" : "not set up, run `/verify config`"}`,
    ];
    if (!roblox.apiKey) missingEssential++;

    const card = new ContainerBuilder()
      .setAccentColor(missingEssential ? COLORS.warn : COLORS.success)
      .addTextDisplayComponents(
        text(`## 🧭 Setup · ${serverName(guild.id)}`),
        text(missingEssential ? `${missingEssential} important item(s) still missing.` : "The essentials are set up. ✅")
      )
      .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
      .addTextDisplayComponents(text([...extras, "", ...lines].join("\n")))
      .addSeparatorComponents(divider())
      .addTextDisplayComponents(
        text("-# ✅ done · ❌ needed for it to work · ⚪ optional or partly set. Use `/settings` to change anything. Every server has its own setup.")
      );

    return interaction.reply({ components: [card], flags: EPHEMERAL_V2, allowedMentions: { parse: [] } });
  },
};
