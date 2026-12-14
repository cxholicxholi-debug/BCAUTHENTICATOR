const { 
  SlashCommandBuilder,
  EmbedBuilder,
  MessageFlags
} = require("discord.js");

const maintenance = require("../../schemas/maintenance");

module.exports = {
  owner: true,

  data: new SlashCommandBuilder()
    .setName("maintenance")
    .setDescription("Toggle maintenance mode")

    .addSubcommand(cmd =>
      cmd.setName("enable")
        .setDescription("Enable maintenance mode")
        .addChannelOption(opt =>
          opt.setName("channel")
            .setDescription("Channel to send announcement")
            .setRequired(true)
        )
    )

    .addSubcommand(cmd =>
      cmd.setName("disable")
        .setDescription("Disable maintenance mode")
        .addChannelOption(opt =>
          opt.setName("channel")
            .setDescription("Channel to send announcement")
            .setRequired(true)
        )
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const channel = interaction.options.getChannel("channel");

    async function send(msg) {
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor("Blurple")
            .setDescription(msg)
        ],
        flags: MessageFlags.Ephemeral
      });
    }

    let data = await maintenance.findOne({ Guild: interaction.guild.id });

    if (!data) {
      data = await maintenance.create({
        Guild: interaction.guild.id,
        Enabled: false
      });
    }

    if (sub === "enable") {
      data.Enabled = true;
      await data.save();

      const embed = new EmbedBuilder()
        .setColor("Orange")
        .setTitle("🚧 Maintenance Mode Enabled")
        .setDescription(
          "We are currently performing scheduled maintenance to improve performance and reliability.\n\n" +
          "During this time, some or all bot features may be unavailable. We appreciate your patience."
        )
        .addFields(
          { name: "Status", value: "🔴 Under Maintenance", inline: true },
          { name: "Started By", value: `<@${interaction.user.id}>`, inline: true }
        )
        .setFooter({ text: "We’ll be back shortly." })
        .setTimestamp();

      await channel.send({ embeds: [embed] });

      return send("🚧 Maintenance mode **ENABLED** and announcement sent.");
    }

    // ✅ DISABLE
    if (sub === "disable") {
      data.Enabled = false;
      await data.save();

      const embed = new EmbedBuilder()
        .setColor("Green")
        .setTitle("✅ Maintenance Complete")
        .setDescription(
          "Maintenance has been successfully completed.\n\n" +
          "All bot features are now fully operational. Thank you for your patience!"
        )
        .addFields(
          { name: "Status", value: "🟢 Online", inline: true },
          { name: "Completed By", value: `<@${interaction.user.id}>`, inline: true }
        )
        .setFooter({ text: "Thank you for using our services." })
        .setTimestamp();

      await channel.send({ embeds: [embed] });

      return send("✅ Maintenance mode **DISABLED** and announcement sent.");
    }
  }
};