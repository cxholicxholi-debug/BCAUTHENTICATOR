const { SlashCommandBuilder, MessageFlags } = require('discord.js');

const CommandSettings = require('../../schemas/commandSettings');
const { section } = require('../../utils/settings');
const botConfig = require('../../utils/botConfig');

const LEGACY_FOUNDER_ROLE_NAME = 'Community Founder';

module.exports = {
    data: new SlashCommandBuilder()
        .setName('enableupdate')
        .setDescription('Re-enable the /update command after a lockdown'),

    async execute(interaction) {
        if (!interaction.inGuild()) {
            return interaction.reply({ content: '❌ This command can only be used in a server.', flags: MessageFlags.Ephemeral });
        }

        const { guild, member, user } = interaction;
        const unlockRoleId = section('antiRaid', guild.id).unlockRoleId;
        const founderRole = guild.roles.cache.find(role => role.name === LEGACY_FOUNDER_ROLE_NAME);

        const allowed =
            user.id === guild.ownerId ||
            user.id === botConfig.OWNER_ID ||
            Boolean(unlockRoleId && member.roles.cache.has(unlockRoleId)) ||
            Boolean(founderRole && member.roles.cache.has(founderRole.id));

        if (!allowed) {
            return interaction.reply({
                content: '❌ Only the server owner (or the unlock role set in `/settings` > Anti-Nuke) can re-enable /update.',
                flags: MessageFlags.Ephemeral
            });
        }

        await CommandSettings.findOneAndUpdate(
            { Guild: guild.id },
            { $set: { updateDisabled: false } },
            { upsert: true, new: true }
        );

        return interaction.reply({ content: '✅ The `/update` command has been re-enabled.', flags: MessageFlags.Ephemeral });
    }
};
