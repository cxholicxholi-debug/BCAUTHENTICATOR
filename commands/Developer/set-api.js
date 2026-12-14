// discord.js v14.19+ (Components V2)
const { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType, MessageFlags } = require("discord.js");

const { respond } = require("../../utils/ui");
const { set, section } = require("../../utils/settings");
const { encrypt } = require("../../utils/secrets");

function maskKey(key) {
  if (!key || key.length < 8) return "••••••••";
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

module.exports = {
  admin: true,

  data: new SlashCommandBuilder()
    .setName("set-api-key")
    .setDescription("Save this server's Roblox Open Cloud API key (and universe ID)")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setContexts(InteractionContextType.Guild)
    .addStringOption((option) => option.setName("key").setDescription("Your Roblox Open Cloud API key").setRequired(true))
    .addStringOption((option) => option.setName("universe-id").setDescription("Your game's universe ID (needed the first time)")),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const newKey = interaction.options.getString("key", true).trim();
    const universeId = interaction.options.getString("universe-id")?.trim();

    if (newKey.length < 8) return respond(interaction, "error", "That doesn't look like a valid key (too short).");
    if (universeId && !/^\d{5,20}$/.test(universeId)) return respond(interaction, "error", "The universe ID must be a number.");

    try {
      const current = section("roblox", interaction.guildId);

      await set(interaction.guildId, "roblox", "apiKey", encrypt(newKey), interaction.user.id);
      if (universeId) await set(interaction.guildId, "roblox", "universeId", universeId, interaction.user.id);

      const hasUniverse = universeId || current.universeId;
      await respond(
        interaction,
        "success",
        `Roblox API key saved for **${interaction.guild.name}**: \`${maskKey(newKey)}\`\n` +
          (hasUniverse
            ? `Universe ID: \`${hasUniverse}\``
            : "⚠️ No universe ID yet. Run this again with `universe-id`, or set it in `/settings` > Roblox.") +
          "\n\n-# Applied instantly, no restart needed. The key is only used for this server."
      );
    } catch (error) {
      console.error("Failed to save the Roblox API key:", error);
      return respond(interaction, "error", "Couldn't save the key. Please try again.");
    }
  },
};
