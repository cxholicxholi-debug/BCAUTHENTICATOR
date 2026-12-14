// Right-click a member > Apps > Infractions (managers only)
const { ContextMenuCommandBuilder, ApplicationCommandType, InteractionContextType, MessageFlags } = require("discord.js");

const ui = require("../../utils/infractionUi");
const { respond, V2 } = require("../../utils/ui");

module.exports = {
  data: new ContextMenuCommandBuilder()
    .setName("Infractions")
    .setType(ApplicationCommandType.User)
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const target = interaction.targetUser;
    if (target.id !== interaction.user.id && !ui.canManage(interaction.member)) {
      return respond(interaction, "error", "You don't have permission to view other people's infractions.");
    }

    return interaction.editReply({ components: [await ui.recordCard(interaction.guildId, target)], flags: V2, allowedMentions: { parse: [] } });
  },
};
