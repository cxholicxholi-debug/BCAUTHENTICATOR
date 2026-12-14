const { Events } = require('discord.js');

module.exports = {
    name: Events.GuildDelete,
    async execute(client, guild) {
        // Unavailable = a Discord outage, not a real removal
        if (guild.available === false) return;

        // Settings stay in the database (and in memory), so everything is back if the bot is re-added
        console.log(`Left guild ${guild.name ?? guild.id}.`);
    }
}
