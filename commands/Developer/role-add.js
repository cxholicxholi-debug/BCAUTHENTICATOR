const {
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags,
} = require("discord.js");

module.exports = {
  admin: true,

  data: new SlashCommandBuilder()
    .setName("role-add")
    .setDescription("Add a role to everyone in the server")
    .addRoleOption((option) =>
      option
        .setName("role")
        .setDescription("The role to give to everyone")
        .setRequired(true),
    ),

  async execute(interaction, client) {
    const role = interaction.options.getRole("role");

    // Check if the bot can manage the role
    if (
      role.position >=
      interaction.guild.members.me.roles.highest.position
    ) {
      const embed = new EmbedBuilder()
        .setColor("Red")
        .setDescription(
          `❌ I cannot give the role ${role} because it is higher than or equal to my highest role.`,
        );

      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Get all members
    const members = await interaction.guild.members.fetch();

    // Don't give the role to bots
    const membersToUpdate = members.filter(
      (member) =>
        !member.user.bot &&
        !member.roles.cache.has(role.id),
    );

    if (membersToUpdate.size === 0) {
      const embed = new EmbedBuilder()
        .setColor("Orange")
        .setDescription(
          `⚠️ Everyone already has the ${role} role.`,
        );

      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Tell the admin that the process has started
    await interaction.reply({
      content: `⏳ Adding ${role} to **${membersToUpdate.size}** members...`,
      flags: MessageFlags.Ephemeral,
    });

    let success = 0;
    let failed = 0;

    // Add role to every member
    for (const member of membersToUpdate.values()) {
      try {
        await member.roles.add(role);
        success++;
      } catch (error) {
        failed++;
        console.error(
          `Failed to give ${role.name} to ${member.user.tag}:`,
          error,
        );
      }
    }

    const embed = new EmbedBuilder()
      .setColor("Green")
      .setTitle("✅ Role Added")
      .setDescription(
        `Successfully added ${role} to **${success}** members.`,
      )
      .addFields(
        {
          name: "Successful",
          value: `${success}`,
          inline: true,
        },
        {
          name: "Failed",
          value: `${failed}`,
          inline: true,
        },
      )
      .setTimestamp();

    await interaction.editReply({
      content: null,
      embeds: [embed],
    });
  },
};
