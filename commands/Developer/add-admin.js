const {
  SlashCommandBuilder,
  PermissionFlagsBits,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('admin')
    .setDescription('Give an existing role administrator permissions.')
    .addRoleOption(option =>
      option
        .setName('role')
        .setDescription('The role to give permissions to')
        .setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    const role = interaction.options.getRole('role');

    // Make sure the bot can manage the role
    if (role.position >= interaction.guild.members.me.roles.highest.position) {
      return interaction.reply({
        content: '❌ I cannot edit this role because it is higher than or equal to my highest role.',
      });
    }

    try {
      // Keep existing permissions and add admin
      const permissions = [
        ...role.permissions.toArray(),

        // Moderation
        PermissionFlagsBits.BanMembers,
        PermissionFlagsBits.KickMembers,
        PermissionFlagsBits.ModerateMembers,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.ViewAuditLog,

        // Administrator
        PermissionFlagsBits.Administrator,
      ];

      await role.setPermissions([...new Set(permissions)]);

      await interaction.reply({
        content: `✅ ${role} now has **Administrator** and moderator permissions.`,
      });

    } catch (error) {
      console.error(error);

      await interaction.reply({
        content: '❌ I could not update that role. Make sure I have **Manage Roles** and that my bot role is above the target role.',
      });
    }
  },
};