// discord.js v14.19+
const { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType, MessageFlags } = require("discord.js");
const { publishDirectory, refreshDirectory } = require("../../utils/directory");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("embed")
    .setDescription("Post or refresh the community directory")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) => s.setName("post").setDescription("Post the directory (replaces the old one)"))
    .addSubcommand((s) => s.setName("refresh").setDescription("Re-sync the posted directory with your settings")),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const sub = interaction.options.getSubcommand();
    const result = sub === "post"
      ? await publishDirectory(interaction.guild)
      : await refreshDirectory(interaction.guild);

    if (result.ok) {
      return interaction.editReply(
        sub === "post"
          ? `Directory posted in ${result.channel}. Edit anything in \`/settings\` and it updates automatically.`
          : `Directory refreshed in ${result.channel}.`,
      );
    }

    const reasons = {
      "no-channel": "Set a **Directory channel** in `/settings` → Directory first (and make sure I can send messages there).",
      "not-posted": "The directory hasn't been posted yet. Run `/directory post` first.",
    };
    return interaction.editReply(reasons[result.reason] ?? "Something went wrong posting the directory.");
  },
};