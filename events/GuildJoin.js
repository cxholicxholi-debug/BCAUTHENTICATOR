const { Events, ChannelType, PermissionFlagsBits } = require('discord.js');

module.exports = {
    name: Events.GuildCreate,
    async execute(client, guild) {
        console.log(`Joined guild ${guild.name} (${guild.id}) with ${guild.memberCount} members!`);

        // Point the person who added the bot at the setup steps
        const message =
            '👋 Thanks for adding me! Every server has its own setup.\n' +
            '• Run `/setup` to see what is left to configure\n' +
            '• Run `/settings` to pick roles, channels and options (Administrators only)\n' +
            '• Run `/set-api-key` to connect your Roblox game';

        const me = guild.members.me;
        const channel =
            guild.systemChannel ??
            guild.channels.cache.find(c => c.type === ChannelType.GuildText && c.permissionsFor(me)?.has(PermissionFlagsBits.SendMessages));

        if (channel?.permissionsFor(me)?.has(PermissionFlagsBits.SendMessages)) {
            await channel.send(message).catch(() => {});
        }
    }
}
