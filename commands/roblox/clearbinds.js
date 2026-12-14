// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  MessageFlags,
} = require("discord.js");

const bindSchema = require("../../schemas/groupBinds");
const { clearConfirmCard } = require("../../utils/bindUi");
const { respond, V2 } = require("../../utils/ui");

module.exports = {
  maintenance: true,
  data: new SlashCommandBuilder()
    .setName("clearbinds")
    .setDescription("Remove all Roblox group binds for this server")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles)) {
      return respond(interaction, "error", "You need the Manage Roles permission to clear binds.");
    }

    try {
      const data = await bindSchema.findOne({ Guild: interaction.guildId });
      if (!data?.Binds.length) return respond(interaction, "info", "No binds exist for this server.");

      // Destructive, so it asks first. The buttons are handled by buttons/bind_ui.js
      return interaction.reply({ components: [clearConfirmCard(data.Binds.length)], flags: MessageFlags.Ephemeral | V2 });
    } catch (error) {
      console.error("[CLEARBINDS] Failed:", error);
      return respond(interaction, "error", "Failed to clear binds.");
    }
  },
};
