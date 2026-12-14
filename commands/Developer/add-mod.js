const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  PermissionsBitField,
  MessageFlags,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('addmod')
    .setDescription('Give an existing role moderator permissions.')
    .addRoleOption(option =>
      option
        .setName('role')
        .setDescription('The role to give moderator permissions')
        .setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    const role = interaction.options.getRole('role');

    // Make sure the bot can manage the role
    if (role.position >= interaction.guild.members.me.roles.highest.position) {
      return interaction.reply({
        content: '❌ I cannot edit this role because it is higher than or equal to my highest role.',
        flags: MessageFlags.Ephemeral,
    });
    }

    const permissions = [
      PermissionFlagsBits.BanMembers,
      PermissionFlagsBits.KickMembers,
      PermissionFlagsBits.ModerateMembers, // Timeout
      PermissionFlagsBits.ManageMessages,
      PermissionFlagsBits.ViewAuditLog,
    ];

    try {
      // Add to the role's existing permissions. The old code replaced them all, wiping things like Send Messages.
      await role.setPermissions(new PermissionsBitField(role.permissions).add(permissions));

      await interaction.reply({
        content: `✅ ${role} has been given moderator permissions (its other permissions were kept).`,
        flags: MessageFlags.Ephemeral,
        allowedMentions: { parse: [] },
      });
    } catch (error) {
      console.error(error);

      await interaction.reply({
        content: '❌ I could not update that role. Make sure I have **Manage Roles** permission.',
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};