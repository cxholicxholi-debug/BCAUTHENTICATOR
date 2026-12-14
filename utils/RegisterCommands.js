const { REST } = require('@discordjs/rest');
const { Routes } = require('discord-api-types/v10');
const { InteractionContextType } = require('discord.js');

module.exports = async (client) => {
    console.log('Started refreshing application (/) commands.');

    // Just buckets for everything lol
    const commands = new Map();
    const devCommands = new Map();
    let prepareFailures = 0;

    // loop through each command in the client.commands cache
    for (const command of client.commands.values()) {
        const name = command.data?.name ?? 'unknown';

        try {
            if (!command.data) throw new Error('No command.data found - Did you forget to save the file?');

            const json = command.data.toJSON();

            // Replaces the deprecated dm_permission. Guild-only unless the command sets its own.
            json.contexts ??= [InteractionContextType.Guild];

            // Owner-only commands go to your own server (DEV_GUILD_ID) when one is set, so other servers
            // never even see them. Without DEV_GUILD_ID they register everywhere but still only work for the owner.
            const ownerOnly = command.dev || command.owner;
            const bucket = ownerOnly && client.config.DEV_GUILD_ID ? devCommands : commands;
            if (bucket.has(json.name)) {
                console.warn(`[REGISTER] Duplicate command "${json.name}" skipped.`);
                continue;
            }
            bucket.set(json.name, json);
        } catch (error) {
            console.error(`[REGISTER] Failed to prepare "${name}":`, error.message ?? error);
            prepareFailures++;
        }
    }

    // Registering replaces Discord's whole command list, so a partly broken load would delete working commands
    if (prepareFailures > 0) {
        console.error(`[REGISTER] ${prepareFailures} command(s) failed to load, so the command list was NOT updated (your existing slash commands are untouched). Fix the errors above and restart.`);
        return;
    }


    const rest = new REST({ version: '10' }).setToken(client.config.TOKEN);

    const jobs = [
        rest.put(Routes.applicationCommands(client.config.APP_ID), { body: [...commands.values()] }),
    ];

    // Only do this if there is a guild id set
    if (client.config.DEV_GUILD_ID) {
        jobs.push(
            rest.put(
                Routes.applicationGuildCommands(client.config.APP_ID, String(client.config.DEV_GUILD_ID)),
                { body: [...devCommands.values()] }
            )
        );
    }

    // Awaited, so the success message is only logged when Discord actually accepted the commands
    const results = await Promise.allSettled(jobs);
    const failed = results.filter((r) => r.status === 'rejected');

    for (const r of failed) console.error('[REGISTER] Failed to sync commands:', r.reason);
    if (!failed.length) console.info(`Successfully reloaded ${commands.size} application (/) commands.`);
};
