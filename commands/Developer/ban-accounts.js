const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const Honeypot = require('../../schemas/honeypot');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('comp-accounts')
    .setDescription('Manage the compromised-accounts')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addSubcommand((s) =>
      s
        .setName('setup')
        .setDescription('Set up the honeypot')
        .addChannelOption((o) =>
          o
            .setName('trap')
            .setDescription('spam channel')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true),
        )
        .addChannelOption((o) =>
          o
            .setName('log')
            .setDescription('Where alerts get sent')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true),
        )
        .addStringOption((o) =>
          o
            .setName('action')
            .setDescription('What to do to the poster (default: softban)')
            .addChoices(
              { name: 'Softban (ban + unban, wipes their messages)', value: 'softban' },
              { name: 'Ban', value: 'ban' },
              { name: 'Kick', value: 'kick' },
              { name: 'Timeout 24h', value: 'timeout' },
            ),
        ),
    )
    .addSubcommand((s) => s.setName('disable').setDescription('Turn the honeypot off'))
    .addSubcommand((s) => s.setName('status').setDescription('Show current config')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'setup') {
      const trap = interaction.options.getChannel('trap');
      const log = interaction.options.getChannel('log');
      const action = interaction.options.getString('action') ?? 'softban';

      await Honeypot.findOneAndUpdate(
        { guildId: interaction.guildId },
        { trapId: trap.id, logId: log.id, action },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );

      const warning = new EmbedBuilder()
        .setColor(0xed4245)
        .setTitle('🍯 Do NOT post in this channel')
        .setDescription(
          'This channel is a security trap for **compromised accounts**.\n\n' +
            'Any message sent here will result in an automatic removal from the server and ' +
            'deletion of your recent messages. If you are a real member/, just leave this channel alone.',
        )
        .setFooter({ text: 'Automated security system' });

      await trap.send({ embeds: [warning] });

      return interaction.reply({
        content: `Honeypot active in ${trap}. Alerts go to ${log}. Action: **${action}**.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'disable') {
      await Honeypot.deleteOne({ guildId: interaction.guildId });
      return interaction.reply({
        content: 'Honeypot disabled.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // status
    const cfg = await Honeypot.findOne({ guildId: interaction.guildId });
    return interaction.reply({
      content: cfg
        ? `Trap: <#${cfg.trapId}> | Log: <#${cfg.logId}> | Action: **${cfg.action}**`
        : 'Honeypot is not set up.',
      flags: MessageFlags.Ephemeral,
    });
  },
};