// commands/admin/appeal-cooldown.js
// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  MessageFlags,
} = require("discord.js");

const BanAppeal = require("../../schemas/banappeals");
const { cfg } = require("../../utils/banAppeals");
const { respond } = require("../../utils/ui");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("appeal-cooldown")
    .setDescription("Manage ban appeal cooldowns")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((sub) =>
      sub
        .setName("reset")
        .setDescription("Let a user submit a new ban appeal right away")
        .addUserOption((option) =>
          option.setName("user").setDescription("The user whose appeal cooldown you want to reset").setRequired(true)
        )
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const user = interaction.options.getUser("user", true);
    const cooldownMs = (cfg().cooldownDays ?? 7) * 86_400_000;

    if (!cooldownMs) {
      return respond(interaction, "info", "Appeal cooldowns are turned off (`banAppeals.cooldownDays` is 0), so there's nothing to reset.");
    }

    try {
      // Same condition the Appeal button uses to block someone
      const { matchedCount } = await BanAppeal.updateMany(
        {
          guildId: interaction.guildId,
          userId: user.id,
          status: "denied",
          reviewedAt: { $gt: new Date(Date.now() - cooldownMs) },
        },
        { $set: { reviewedAt: new Date(0) } }
      );

      if (!matchedCount) {
        return respond(interaction, "info", `${user} doesn't have an active appeal cooldown.`);
      }

      return respond(
        interaction,
        "success",
        `Reset the appeal cooldown for ${user}. They can submit a new appeal now.`
      );
    } catch (error) {
      console.error("Appeal cooldown reset error:", error);
      return respond(interaction, "error", "Something went wrong resetting that cooldown. Please try again.");
    }
  },
};