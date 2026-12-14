'use strict';

// Stop early with a clear message if the installed discord.js is too old (an old node_modules folder is the usual cause)
{
    const MIN = [14, 27, 0];
    let installed = 'not installed';
    try {
        // discord.js blocks require('discord.js/package.json'), so walk up from its entry file instead
        const fs = require('fs');
        const path = require('path');
        let dir = path.dirname(require.resolve('discord.js'));
        while (dir !== path.dirname(dir)) {
            const file = path.join(dir, 'package.json');
            if (fs.existsSync(file)) {
                const info = JSON.parse(fs.readFileSync(file, 'utf8'));
                if (info.name === 'discord.js') { installed = info.version; break; }
            }
            dir = path.dirname(dir);
        }
    } catch { /* handled below */ }

    const parts = installed.split('.').map(n => parseInt(n, 10) || 0);
    const tooOld = installed === 'not installed' || parts[0] < MIN[0] || (parts[0] === MIN[0] && (parts[1] < MIN[1]));

    if (tooOld) {
        console.error(
            `\n[STARTUP] discord.js (${installed}) is installed, but this bot needs ${MIN.join('.')} or newer.\n` +
            '          Your node_modules folder is out of date. Fix it with:\n\n' +
            '            1. Delete the node_modules folder\n' +
            '            2. Run:  npm install\n' +
            '            3. Run:  node .\n'
        );
        process.exit(1);
    }
}

const dns = require('dns');
const mongoose = require('mongoose');
const {
    Client,
    Events,
    AuditLogEvent,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    AttachmentBuilder,
    MessageFlags,
    Partials,
    PermissionFlagsBits,
} = require('discord.js');

const CommandSettings = require('./schemas/commandSettings.js');
const Honeypot = require('./schemas/honeypot.js');

dns.setDefaultResultOrder('ipv4first');

// =====================================================
// BOT OWNER
// =====================================================

const botConfig = require('./utils/botConfig');
const { runWithGuild } = require('./utils/context');
const { verifyRoles } = require('./utils/verifyRoles');
const { section } = require('./utils/settings');

// Bot-wide owner. Everything else (roles, channels, Roblox keys) is saved per server with /settings.
const OWNER_ID = botConfig.OWNER_ID;

// =====================================================
// CLIENT
// =====================================================

const client = new Client({
    intents: [
        'Guilds',
        'GuildMembers',
        'GuildModeration',
        'DirectMessages',
        'MessageContent',
        'GuildMessages',
        // The three below are only needed if one of your event files listens for
        // reactions or typing. If none do, removing them cuts gateway traffic.
        'GuildMessageReactions',
        'GuildMessageTyping',
        'DirectMessageReactions',
        'DirectMessageTyping'
    ],
    partials: [
        Partials.Channel
    ]
});

// Bot-wide values only (token, database, owner). Per-server setup lives in the database (/settings).
client.config = botConfig;

const settings = require('./utils/settings');

const maintenance = require('./schemas/maintenance');
const StaffApplication = require('./schemas/staffapplications.js');
const StaffApplicationSettings = require('./schemas/staffapplicationssettings.js');

const {
    activeApplications,
    questions,
    sendQuestion,
    cancelRow
} = require('./utils/staffApplications');

const { handleSuggestionMessage } = require('./utils/suggestionForm.js');
const { handleBugReportMessage } = require('./utils/bugReportForm-temp.js');
const { createDetector } = require('./utils/wordFilter.js');

require('./utils/ComponentLoader.js')(client);
require('./utils/EventLoader.js')(client);
require('./utils/RegisterCommands.js')(client);

// =====================================================
// STARTUP: MongoDB first, then login
// =====================================================
// Connecting before login means settings and the maintenance check are ready by the time the first
// interaction arrives. If MongoDB is down the bot still logs in, same as before.

(async () => {
    if (!client.config.MONGOURL) {
        console.warn('MongoDB URL missing in config.json');
    } else {
        try {
            await mongoose.connect(client.config.MONGOURL, {
                serverSelectionTimeoutMS: 5000
            });

            console.log('MongoDB connected');

            await require('./utils/migrations').runMigrations();
            await settings.init();
            await require('./utils/ticketTypes').init();
        } catch (err) {
            console.error('MongoDB connection failed:', err);
        }
    }

    console.log('Logging in...');
    await client.login(client.config.TOKEN);
})().catch(err => {
    console.error('Login failed:', err);
    process.exit(1);
});

client.on(Events.Error, error => console.error('Client error:', error));
client.on(Events.Warn, warning => console.warn('Client warning:', warning));

process.on('unhandledRejection', err => console.error('Unhandled rejection:', err));

for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
        console.log(`${signal} received, shutting down.`);
        try {
            await client.destroy();
            await mongoose.disconnect();
        } finally {
            process.exit(0);
        }
    });
}

// =====================================================
// READY
// =====================================================

client.once(Events.ClientReady, async () => {
    console.log(`Logged in as ${client.user.tag}! Serving ${client.guilds.cache.size} server(s).`);
    require('./utils/CheckIntents.js')(client);

    await require('./utils/legacySeed').seedLegacyServers(client).catch(e => console.error('[SETTINGS] Seed failed:', e));
    await require('./utils/migrations').backfillTicketGuilds(client).catch(() => {});

    startRoleSweeps();

    // Web server for "Sign in with Roblox" (needs PUBLIC_URL, see CHANGES-8.md)
    try { require('./utils/oauthServer').start(client); } catch (e) { console.error('[OAUTH] Could not start:', e); }
});

// =====================================================
// ANTI-NUKE SYSTEM
// =====================================================

const antiNukeHistory = new Map();
const antiNukeTriggered = new Set();

const ANTI_NUKE_WINDOW_MS = 5 * 60 * 1000;
const ANTI_NUKE_COOLDOWN_MS = 10 * 60 * 1000;

const ANTI_NUKE_RULES = {
    ban: { threshold: 3, label: 'Member bans' },
    kick: { threshold: 3, label: 'Member kicks' },
    timeout: { threshold: 4, label: 'Member timeouts' },
    channelDelete: { threshold: 2, label: 'Channel deletions' },
    roleDelete: { threshold: 2, label: 'Role deletions' },
    channelPermissions: { threshold: 3, label: 'Channel permission changes' },
    rolePermissions: { threshold: 2, label: 'Role permission changes' },
    webhookCreate: { threshold: 3, label: 'Webhook creations' }
};

function identifyAntiNukeAction(entry) {
    switch (entry.action) {
        case AuditLogEvent.MemberBanAdd:
            return 'ban';

        case AuditLogEvent.MemberKick:
            return 'kick';

        case AuditLogEvent.ChannelDelete:
            return 'channelDelete';

        case AuditLogEvent.RoleDelete:
            return 'roleDelete';

        case AuditLogEvent.ChannelOverwriteCreate:
        case AuditLogEvent.ChannelOverwriteUpdate:
        case AuditLogEvent.ChannelOverwriteDelete:
            return 'channelPermissions';

        case AuditLogEvent.WebhookCreate:
            return 'webhookCreate';

        case AuditLogEvent.MemberUpdate:
            // Only count timeouts being applied, not removed (a removal has no new value)
            return entry.changes?.some(
                change => change.key === 'communication_disabled_until' && change.new
            ) ? 'timeout' : null;

        case AuditLogEvent.RoleUpdate:
            return entry.changes?.some(change => change.key === 'permissions')
                ? 'rolePermissions'
                : null;

        default:
            return null;
    }
}

// Drop stale history so the map can't grow forever for users who never hit a threshold
setInterval(() => {
    const now = Date.now();

    for (const [key, list] of antiNukeHistory) {
        const fresh = list.filter(t => now - t < ANTI_NUKE_WINDOW_MS);

        if (fresh.length) antiNukeHistory.set(key, fresh);
        else antiNukeHistory.delete(key);
    }
}, ANTI_NUKE_WINDOW_MS).unref();

client.on(Events.GuildAuditLogEntryCreate, async (entry, guild) => {
    try {
        const action = identifyAntiNukeAction(entry);
        if (!action) return;

        const executorId = entry.executorId;
        if (!executorId || executorId === client.user.id) return;

        // Everything here is per server: its own exempt list, log channel and Verified/Unverified roles
        const config = section('antiRaid', guild.id);
        if ((config.exemptUserIds || []).includes(executorId)) return;
        if (executorId === guild.ownerId) return;
        const verify = await verifyRoles(guild.id);
        const protectedRoles = new Set([verify.verifiedRoleId, verify.unverifiedRoleId].filter(Boolean));

        const rule = ANTI_NUKE_RULES[action];
        if (!rule) return;

        const now = Date.now();
        const key = `${guild.id}:${executorId}:${action}`;

        const timestamps = (antiNukeHistory.get(key) || []).filter(
            timestamp => now - timestamp < ANTI_NUKE_WINDOW_MS
        );

        timestamps.push(now);
        antiNukeHistory.set(key, timestamps);

        console.log(`[ANTI-NUKE] ${executorId}: ${timestamps.length}/${rule.threshold} ${rule.label}`);

        if (timestamps.length < rule.threshold) return;
        if (antiNukeTriggered.has(key)) return;

        antiNukeTriggered.add(key);

        // Schedule the reset immediately. Before, this ran at the very end of the handler, so any
        // error in between left the key stuck and that user could never trigger again until restart.
        setTimeout(() => {
            antiNukeTriggered.delete(key);
            antiNukeHistory.delete(key);
        }, ANTI_NUKE_COOLDOWN_MS).unref();

        // Lock /update in the background so it doesn't delay the role removal below
        const lockPromise = CommandSettings.findOneAndUpdate(
            { Guild: guild.id },
            { $set: { updateDisabled: true } },
            { upsert: true, new: true }
        ).catch(error => {
            console.error('[ANTI-NUKE] Failed to lock /update:', error);
        });

        const moderator = await guild.members.fetch(executorId).catch(() => null);

        let removedRoles = 0;
        let removalError = null;

        if (!moderator) {
            removalError = 'Moderator could not be fetched.';
        } else {
            const rolesToRemove = moderator.roles.cache.filter(role =>
                role.id !== guild.id &&
                !protectedRoles.has(role.id) &&
                !role.managed &&
                role.editable
            );

            if (rolesToRemove.size > 0) {
                try {
                    await moderator.roles.remove(
                        rolesToRemove,
                        `Anti-nuke triggered: ${rule.label} threshold exceeded.`
                    );

                    removedRoles = rolesToRemove.size;
                } catch (error) {
                    removalError = error.message;
                    console.error('[ANTI-NUKE] Failed to remove roles:', error);
                }
            }
        }

        await lockPromise;

        console.warn(
            `[ANTI-NUKE] Triggered for ${executorId}; action=${action}; roles removed=${removedRoles}`
        );

        const logChannel = config.logChannelId
            ? await guild.channels.fetch(config.logChannelId).catch(() => null)
            : null;

        if (!logChannel?.isTextBased() || !logChannel.isSendable()) {
            console.error('[ANTI-NUKE] Security log channel is missing or unavailable.');
            return;
        }

        const embed = new EmbedBuilder()
            .setColor(0xED4245)
            .setTitle('🚨 Anti-Nuke Protection Triggered')
            .setDescription('A user exceeded an anti-nuke action threshold.')
            .addFields(
                { name: 'Moderator', value: `<@${executorId}>\n\`${executorId}\``, inline: true },
                { name: 'Action', value: rule.label, inline: true },
                { name: 'Actions in 5 Minutes', value: String(timestamps.length), inline: true },
                { name: 'Threshold', value: String(rule.threshold), inline: true },
                { name: 'Roles Removed', value: String(removedRoles), inline: true },
                {
                    name: 'Protected Roles',
                    value: [...protectedRoles].map(id => `<@&${id}>`).join(' and ') || 'None set',
                    inline: false
                },
                {
                    name: 'Result',
                    value: removalError
                        ? removalError.slice(0, 1024)
                        : removedRoles > 0
                            ? 'Manageable roles were removed.'
                            : 'No removable roles were found.',
                    inline: false
                }
            )
            .setTimestamp();

        await logChannel.send({
            embeds: [embed],
            allowedMentions: { parse: [] }
        }).catch(error => {
            console.error('[ANTI-NUKE] Failed to send security log:', error);
        });
    } catch (error) {
        console.error('[ANTI-NUKE] Handler error:', error);
    }
});

// =====================================================
// INTERACTION ROUTER
// =====================================================

// Buttons whose custom IDs carry a record ID after the colon, mapped to the component that handles them
const BUTTON_ALIASES = [
    ['suggestion_approve:', 'suggestion_decision'],
    ['suggestion_deny:', 'suggestion_decision'],
    ['bugreport_approve:', 'bugreport_decision'],
    ['bugreport_deny:', 'bugreport_decision'],
    ['approve:', 'staff_application_decision'],
    ['deny:', 'staff_application_decision']
];

client.on(Events.InteractionCreate, interaction => runWithGuild(interaction.guildId, async () => {
    try {
        // No database = every command would hang for 10 seconds and then fail, so answer right away instead
        if (mongoose.connection.readyState !== 1 && !interaction.isAutocomplete()) {
            return safeReply(interaction, 'The bot can\'t reach its database right now. Please try again in a minute.', true);
        }

        if (interaction.isChatInputCommand() || interaction.isContextMenuCommand()) {
            await handleInteraction(interaction, 'commands');
        } else if (interaction.isButton()) {
            await handleInteraction(interaction, 'buttons');
        } else if (interaction.isAnySelectMenu()) {
            await handleInteraction(interaction, 'dropdowns');
        } else if (interaction.isModalSubmit()) {
            await handleInteraction(interaction, 'modals');
        } else if (interaction.isAutocomplete()) {
            // Commands can export autocomplete(interaction) to suggest choices while someone types
            await client.commands.get(interaction.commandName)?.autocomplete?.(interaction);
        }
    } catch (err) {
        console.error('Interaction Router Error:', err);

        if (!interaction.isAutocomplete()) {
            await safeReply(interaction, 'Something went wrong. Please try again.', true);
        }
    }
}));

async function handleInteraction(interaction, type) {
    const data = interaction.guild
        ? await maintenance.findOne({ Guild: interaction.guild.id }).lean()
        : null;

    if (data?.Enabled) {
        const isMaintenanceCommand =
            interaction.isChatInputCommand() &&
            interaction.commandName === 'maintenance';

        if (!isMaintenanceCommand && interaction.user.id !== OWNER_ID) {
            return safeReply(
                interaction,
                'The bot is currently under maintenance. Try again later.',
                true
            );
        }
    }

    let componentId = interaction.customId ?? interaction.commandName;

    if (interaction.isButton()) {
        const alias = BUTTON_ALIASES.find(([prefix]) => componentId.startsWith(prefix));
        if (alias) componentId = alias[1];
    }

    // Exact match first, then everything before the first ":" so IDs like loa_approve:<userId> or
    // staff_app_answer:<id> resolve to their component.
    const component =
        interaction.client[type]?.get(componentId) ??
        (componentId.includes(':')
            ? interaction.client[type]?.get(componentId.split(':')[0])
            : undefined);

    if (!component) {
        console.error(`Component not found: type=${type}, id=${componentId}`);

        return safeReply(
            interaction,
            'This interaction could not be found. Please contact an administrator.',
            true
        );
    }

    try {
        if (
            component.admin &&
            !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
        ) {
            return safeReply(interaction, 'Only administrators can use this command!', true);
        }

        if (component.owner && interaction.user.id !== OWNER_ID) {
            return safeReply(interaction, 'Only the bot owner can use this command.', true);
        }

        if (
            component.requiredRoleId &&
            !interaction.member?.roles?.cache?.has(component.requiredRoleId)
        ) {
            return safeReply(interaction, 'You do not have permission to use this command.', true);
        }

        await component.execute(interaction, interaction.client);
    } catch (error) {
        console.error('Execution Error:', error);
        await safeReply(interaction, 'There was an error while executing this!', true);
    }
}

async function safeReply(interaction, content, ephemeral = false) {
    const payload = {
        content,
        ...(ephemeral && { flags: MessageFlags.Ephemeral })
    };

    try {
        if (!interaction.deferred && !interaction.replied) {
            await interaction.reply(payload);
        } else {
            await interaction.followUp(payload);
        }
    } catch (error) {
        console.error('SafeReply Error:', error.message);
    }
}

// =====================================================
// DM MESSAGE HANDLER (suggestions, bug reports, staff applications)
// =====================================================

const STAFF_APP_LABELS = {
    roblox: 'Roblox Username and ID',
    discord: 'Discord ID',
    microphone: 'Do you have a microphone?',
    reason: 'Why are you applying?',
    other_staff: 'Staff in another community',
    experience: 'Staff experience and suitability',
    team_role: 'What the staff team assists with',
    support_intro: 'Support ticket introduction',
    stress: 'Handling stressful situations'
};

const wordCount = text => text.split(/\s+/).filter(Boolean).length;

client.on(Events.MessageCreate, async message => {
    try {
        if (message.author.bot || message.guild) return;

        if (await handleSuggestionMessage(message)) return;
        if (await handleBugReportMessage(message)) return;

        const application = activeApplications.get(message.author.id);
        if (!application) return;

        await runWithGuild(application.guildId, () => handleStaffApplicationMessage(message, application));
    } catch (error) {
        console.error('DM message handler error:', error);

        await message.reply(
            'An error occurred while processing your request. Please contact an administrator.'
        ).catch(() => {});
    }
});

async function handleStaffApplicationMessage(message, application) {
    const content = message.content.trim();
    const upper = content.toUpperCase();

    if (upper === 'CANCEL') {
        activeApplications.delete(message.author.id);
        await message.reply('Your staff application has been cancelled.');
        return;
    }

    if (upper === 'SUBMIT') {
        await submitStaffApplication(message, application);
        return;
    }

    const question = questions[application.index];

    if (!question) {
        await message.reply('You have answered all questions. Send SUBMIT to submit your application.');
        return;
    }

    if (!content) {
        await message.reply('Please enter an answer.');
        return;
    }

    if (
        ['microphone', 'other_staff'].includes(question.id) &&
        !['yes', 'no'].includes(content.toLowerCase())
    ) {
        await message.reply('Please answer Yes or No.');
        return;
    }

    if (
        question.id === 'stress' &&
        !['good', 'somewhat good', 'terribly'].includes(content.toLowerCase())
    ) {
        await message.reply('Please answer Good, Somewhat good, or Terribly.');
        return;
    }

    if (
        ['reason', 'experience', 'team_role'].includes(question.id) &&
        wordCount(content) < 10
    ) {
        await message.reply('Please provide a more detailed answer before continuing.');
        return;
    }

    application.answers[question.id] = content;
    application.index++;

    if (application.index < questions.length) {
        await sendQuestion(message.author, application);
    } else {
        await message.reply({
            content:
                `You have answered all ${questions.length} questions. Send SUBMIT to submit your application, or use the Cancel Application button.`,
            components: [cancelRow()]
        });
    }
}

async function submitStaffApplication(message, application) {
    // Stops a double-sent SUBMIT from creating two applications
    if (application.submitting) return;

    if (application.index < questions.length) {
        await message.reply(
            `You still need to answer Question ${application.index + 1}/${questions.length}.`
        );
        return;
    }

    application.submitting = true;

    try {
        const appSettings = await StaffApplicationSettings.findOne({
            guildId: application.guildId
        });

        if (appSettings?.enabled === false) {
            activeApplications.delete(message.author.id);
            await message.reply('Applications have been closed. Your application was not submitted.');
            return;
        }

        const existing = await StaffApplication.findOne({
            guildId: application.guildId,
            userId: message.author.id,
            status: 'pending'
        });

        if (existing) {
            activeApplications.delete(message.author.id);
            await message.reply('You already have a pending application.');
            return;
        }

        const staffConfig = section('staffApplications', application.guildId);

        if (!staffConfig.reviewChannelId) {
            await message.reply(
                'The application review channel is not configured. Please contact an administrator.'
            );
            return;
        }

        const reviewChannel = await client.guilds.cache.get(application.guildId)?.channels
            .fetch(staffConfig.reviewChannelId).catch(() => null);

        if (!reviewChannel?.isTextBased() || !reviewChannel.isSendable()) {
            await message.reply(
                'The application review channel is unavailable. Please contact an administrator.'
            );
            return;
        }

        const saved = await StaffApplication.create({
            guildId: application.guildId,
            userId: message.author.id,
            answers: application.answers,
            status: 'pending'
        });

        // Discord caps the combined text of an embed at 6000 characters, but nine fields of up to
        // 1024 characters each is 9216. Long answers used to make the send fail and the application
        // get thrown away. Each answer is now shortened to fit and the full text is attached as a file.
        const title = 'New Staff Application';
        const description =
            `**Applicant:** <@${message.author.id}>\n` +
            `**Discord ID:** \`${message.author.id}\``;
        const footer = 'Some answers were shortened. Full answers are attached.';

        const names = questions.map(q => STAFF_APP_LABELS[q.id] ?? q.id);
        const overhead =
            title.length + description.length + footer.length +
            names.reduce((total, name) => total + name.length, 0);

        const perField = Math.max(
            100,
            Math.min(1024, Math.floor((5800 - overhead) / questions.length))
        );

        const embed = new EmbedBuilder()
            .setColor(staffConfig.panelColor ?? 0x5865F2)
            .setTitle(title)
            .setDescription(description)
            .setTimestamp();

        let truncated = false;
        const fullAnswers = [];

        questions.forEach((question, index) => {
            const answer = String(application.answers[question.id] ?? 'No answer provided');

            fullAnswers.push(`${index + 1}. ${names[index]}\n${answer}`);

            if (answer.length > perField) truncated = true;

            embed.addFields({
                name: names[index],
                value: answer.length > perField ? `${answer.slice(0, perField - 3)}...` : answer,
                inline: false
            });
        });

        if (truncated) embed.setFooter({ text: footer });

        const files = truncated
            ? [new AttachmentBuilder(
                Buffer.from(fullAnswers.join('\n\n'), 'utf8'),
                { name: `application-${message.author.id}.txt` }
            )]
            : [];

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`approve:${saved.id}`)
                .setLabel('Approve')
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId(`deny:${saved.id}`)
                .setLabel('Deny')
                .setStyle(ButtonStyle.Danger)
        );

        const reviewRoleIds = staffConfig.reviewRoleIds || [];

        try {
            const reviewMessage = await reviewChannel.send({
                content: reviewRoleIds.map(roleId => `<@&${roleId}>`).join(' ') || undefined,
                embeds: [embed],
                files,
                components: [row],
                allowedMentions: { roles: reviewRoleIds }
            });

            saved.reviewChannelId = reviewChannel.id;
            saved.reviewMessageId = reviewMessage.id;

            await saved.save();
        } catch (error) {
            await StaffApplication.deleteOne({ _id: saved._id });
            throw error;
        }

        activeApplications.delete(message.author.id);

        await message.reply('Your staff application has been submitted successfully for review!');
    } finally {
        application.submitting = false;
    }
}

// =====================================================
// MEMBER JOIN + ROLE CLEANUP
// =====================================================

client.on(Events.GuildMemberAdd, async member => {
    if (member.user.bot) return;

    try {
        // Only servers that set up /verify use an Unverified role
        const { enabled, unverifiedRoleId } = await verifyRoles(member.guild.id);
        if (!enabled || !unverifiedRoleId) return;

        const unverifiedRole = member.guild.roles.cache.get(unverifiedRoleId);
        if (!unverifiedRole) return;

        if (!unverifiedRole.editable) {
            console.log(
                `I cannot give the Unverified role in ${member.guild.name} because it is higher than or equal to my highest role.`
            );
            return;
        }

        await member.roles.add(unverifiedRole);
        console.log(`Added Unverified role to ${member.user.tag} in ${member.guild.name}`);
    } catch (error) {
        console.error(`Failed to give Unverified role to ${member.user.tag}:`, error);
    }
});

async function removeStaleUnverified(member) {
    if (member.user.bot) return;

    const { unverifiedRoleId, verifiedRoleId } = await verifyRoles(member.guild.id);
    if (!unverifiedRoleId || !verifiedRoleId) return;
    if (!member.roles.cache.has(unverifiedRoleId)) return;
    if (!member.roles.cache.has(verifiedRoleId)) return;

    try {
        await member.roles.remove(unverifiedRoleId, 'User has the Verified role');
        console.log(`Removed Unverified from ${member.user.tag} in ${member.guild.name}`);
    } catch (error) {
        console.error(`Failed to remove Unverified from ${member.user.tag}:`, error.message);
    }
}

// Reacts the moment roles change, instead of scanning every cached member every 10 seconds
client.on(Events.GuildMemberUpdate, (_oldMember, newMember) => {
    removeStaleUnverified(newMember);
});

let sweepingRoles = false;

async function sweepRoles() {
    if (sweepingRoles) return;
    sweepingRoles = true;

    try {
        for (const guild of client.guilds.cache.values()) {
            for (const member of guild.members.cache.values()) {
                await removeStaleUnverified(member);
            }
        }
    } catch (error) {
        console.error('Role sweep error:', error);
    } finally {
        sweepingRoles = false;
    }
}

// Safety net for anything the event missed (for example roles changed while the bot was offline)
function startRoleSweeps() {
    (async () => {
        for (const guild of client.guilds.cache.values()) {
            await guild.members.fetch().catch(error => {
                console.warn(`Could not fetch members for ${guild.name}:`, error.message);
            });
        }

        await sweepRoles();
        console.log('Role checker started.');
    })();

    setInterval(sweepRoles, 10 * 60 * 1000).unref();
}

// =====================================================
// HONEYPOT (compromised account trap)
// =====================================================
// Set HONEYPOT_DEBUG to true to log why messages in your server are or aren't treated as hits.

const HONEYPOT_DEBUG = false;
const HONEYPOT_CACHE_TTL_MS = 30 * 1000;

// This used to be a database query on every single guild message. The result is now cached, including
// "no honeypot configured". After your honeypot command saves a change, call
// client.honeypotCache.delete(guildId) to apply it instantly instead of waiting up to 30 seconds.
const honeypotCache = new Map();
client.honeypotCache = honeypotCache;

async function getHoneypotConfig(guildId) {
    const cached = honeypotCache.get(guildId);
    if (cached && cached.expires > Date.now()) return cached.cfg;

    const cfg = await Honeypot.findOne({ guildId }).lean();
    honeypotCache.set(guildId, { cfg, expires: Date.now() + HONEYPOT_CACHE_TTL_MS });
    return cfg;
}

const HONEYPOT_DM_VERB = {
    ban: 'banned from',
    kick: 'kicked from',
    timeout: 'timed out in',
    softban: 'removed from'
};

client.on(Events.MessageCreate, async message => {
    try {
        if (!message.guild || message.author.bot) return;

        const cfg = await getHoneypotConfig(message.guild.id);

        if (!cfg) {
            if (HONEYPOT_DEBUG) console.log(`[HONEYPOT] no config for guild ${message.guild.id}`);
            return;
        }

        if (message.channel.id !== cfg.trapId) {
            if (HONEYPOT_DEBUG) {
                console.log(`[HONEYPOT] ignored: message in ${message.channel.id}, trap is ${cfg.trapId}`);
            }
            return;
        }

        const action = cfg.action ?? 'ban';
        console.log(`[HONEYPOT] hit by ${message.author.tag} (${message.author.id}), action=${action}`);

        const member =
            message.member ??
            (await message.guild.members.fetch(message.author.id).catch(() => null));

        // Never punish staff who are just testing or chatting
        if (member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
            console.log('[HONEYPOT] skipped: member has Manage Messages or Administrator');
            return;
        }

        const content = message.content?.slice(0, 1000) || '*No text (attachment/embed only)*';

        await message.delete().catch(e => {
            console.log('[HONEYPOT] delete failed:', e.message);
        });

        let result = '';
        const reason = 'Honeypot triggered: likely compromised account';

        try {
            if (!member) throw new Error('Member not found');
            if (action === 'timeout' && !member.moderatable) throw new Error('Cannot timeout this member');
            if (action === 'kick' && !member.kickable) throw new Error('Cannot kick this member');
            if (['ban', 'softban'].includes(action) && !member.bannable) {
                throw new Error('Cannot ban this member (role hierarchy or missing Ban Members permission)');
            }

            // Best-effort DM so a real owner knows how to recover
            await message.author
                .send(
                    `You were ${HONEYPOT_DM_VERB[action] ?? 'removed from'} **${message.guild.name}** because your account posted in a security trap channel. ` +
                    'Your account is probably compromised. Change your password, enable 2FA, and revoke unknown authorized apps.'
                )
                .catch(() => {});

            switch (action) {
                case 'ban':
                    await message.guild.members.ban(message.author.id, {
                        reason,
                        deleteMessageSeconds: 604800
                    });
                    result = '🔨 Banned (7 days of messages deleted)';
                    break;

                case 'kick':
                    await member.kick(reason);
                    result = '👢 Kicked';
                    break;

                case 'timeout':
                    await member.timeout(24 * 60 * 60 * 1000, reason);
                    result = '⏳ Timed out for 24h';
                    break;

                default: // softban
                    await message.guild.members.ban(message.author.id, {
                        reason,
                        deleteMessageSeconds: 604800
                    });
                    await message.guild.members.unban(message.author.id, 'Softban: honeypot cleanup');
                    result = '🧹 Softbanned (messages wiped, can rejoin)';
            }
        } catch (err) {
            console.log('[HONEYPOT] action failed:', err.message);
            result = `⚠️ Action failed: ${err.message}`;
        }

        const embed = new EmbedBuilder()
            .setColor(0xed4245)
            .setTitle('🚨 Possible compromised account')
            .setThumbnail(message.author.displayAvatarURL())
            .addFields(
                { name: 'User', value: `${message.author} (\`${message.author.tag}\`)`, inline: true },
                { name: 'ID', value: `\`${message.author.id}\``, inline: true },
                { name: 'Action', value: result },
                {
                    name: 'Account created',
                    value: `<t:${Math.floor(message.author.createdTimestamp / 1000)}:R>`,
                    inline: true
                },
                {
                    name: 'Joined server',
                    value: member?.joinedTimestamp
                        ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>`
                        : 'Unknown',
                    inline: true
                },
                { name: 'Message', value: content }
            )
            .setTimestamp();

        const logChannel = await message.guild.channels.fetch(cfg.logId).catch(() => null);

        if (!logChannel?.isTextBased()) {
            console.log('[HONEYPOT] log channel not found or not text-based:', cfg.logId);
            return;
        }

        await logChannel.send({
            embeds: [embed],
            allowedMentions: { parse: [] }
        }).catch(e => console.log('[HONEYPOT] could not send log embed:', e.message));
    } catch (err) {
        console.error('[HONEYPOT] crashed:', err);
    }
});

// =====================================================
// WORD FILTER
// =====================================================
// Matching logic lives in utils/wordFilter.js. Test it with: node utils/wordFilter.js --test

const FILTER = {
    // Anyone with Manage Messages or Administrator is skipped automatically.
    // Don't spam the same person with DMs.
    dmCooldownMs: 30_000,

    // Optional escalation: N hits inside the window => timeout.
    timeout: {
        enabled: false,
        strikes: 3,
        windowMs: 10 * 60_000,
        durationMs: 5 * 60_000,
    },
};

// Each server picks its own words in /settings > Word Filter (comma separated). Empty = filter is off.
// Detectors are built once per word list and reused.
const detectorCache = new Map(); // "word1,word2" -> detect functions

function getDetect(words) {
    const key = words.join(',');
    let detectors = detectorCache.get(key);

    if (!detectors) {
        detectors = words.map(word => createDetector({
            target: word,
            maxDistance: word.length <= 4 ? 0 : 1,
            matchInsideWords: word.length >= 5,
            allowlist: word === 'lloyd' ? ['floyd', 'lloyds', 'pinkfloyd', 'cloyd'] : [],
        }));
        detectorCache.set(key, detectors);
    }

    return text => {
        for (const detect of detectors) {
            const hit = detect(text);
            if (hit) return hit;
        }
        return null;
    };
}

const filterWords = guildId =>
    String(section('wordFilter', guildId).words ?? '')
        .split(',')
        .map(w => w.trim().toLowerCase())
        .filter(w => w.length >= 3)
        .slice(0, 25);

const dmCooldown = new Map(); // guildId:userId -> timestamp
const strikes = new Map();    // guildId:userId -> [timestamps]

// Keep both maps from growing forever
setInterval(() => {
    const now = Date.now();

    for (const [id, last] of dmCooldown) {
        if (now - last > FILTER.dmCooldownMs) dmCooldown.delete(id);
    }

    for (const [id, list] of strikes) {
        const fresh = list.filter(t => now - t < FILTER.timeout.windowMs);

        if (fresh.length) strikes.set(id, fresh);
        else strikes.delete(id);
    }
}, 5 * 60_000).unref();

function isFilterExempt(message) {
    const member = message.member;
    if (!member) return false;

    if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
    return member.permissions.has(PermissionFlagsBits.ManageMessages);
}

function recordStrike(key) {
    const now = Date.now();
    const list = (strikes.get(key) || []).filter(t => now - t < FILTER.timeout.windowMs);

    list.push(now);
    strikes.set(key, list);

    return list.length;
}

const clip = (text, max = 300) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

async function sendFilterDM(message) {
    const cooldownKey = `${message.guild.id}:${message.author.id}`;
    const last = dmCooldown.get(cooldownKey) || 0;
    if (Date.now() - last < FILTER.dmCooldownMs) return 'skipped (cooldown)';

    dmCooldown.set(cooldownKey, Date.now());

    const embed = new EmbedBuilder()
        .setColor(0xfaa61a)
        .setTitle('Your message was removed')
        .setDescription(
            `A message you sent in **${message.guild.name}** contained a word that isn't allowed there, so it was deleted.`
        )
        .addFields({ name: 'Your message', value: clip(message.content) || '(empty)' })
        .setFooter({ text: 'If you think this was a mistake, contact a moderator.' })
        .setTimestamp();

    try {
        await message.author.send({ embeds: [embed] });
        return 'sent';
    } catch (err) {
        if (err.code === 50007) return 'failed (DMs closed)';
        console.warn('DM failed:', err.message);
        return 'failed';
    }
}

async function sendFilterLog(message, hit, dmStatus, timedOut) {
    const logChannelId = section('wordFilter', message.guild.id).logChannelId;
    if (!logChannelId) return;

    const channel = await message.guild.channels.fetch(logChannelId).catch(() => null);
    if (!channel?.isTextBased() || !channel.isSendable()) return;

    const embed = new EmbedBuilder()
        .setColor(0xfaa61a)
        .setTitle('Filtered word removed')
        .addFields(
            { name: 'User', value: `${message.author} (\`${message.author.id}\`)`, inline: true },
            { name: 'Channel', value: `<#${message.channelId}>`, inline: true },
            { name: 'Matched', value: `\`${hit.token}\``, inline: true },
            { name: 'DM', value: dmStatus, inline: true },
            { name: 'Timed out', value: timedOut ? 'Yes' : 'No', inline: true },
            { name: 'Message', value: clip(message.content, 1000) || '(empty)' },
        )
        .setTimestamp();

    await channel.send({
        embeds: [embed],
        allowedMentions: { parse: [] }
    }).catch(e => console.warn('Filter log failed:', e.message));
}

async function handleFilteredMessage(message) {
    try {
        if (message.partial) message = await message.fetch();
        if (!message.guild || !message.author || message.author.bot) return;
        if (!message.content) return;

        const words = filterWords(message.guild.id);
        if (!words.length || isFilterExempt(message)) return;

        const hit = getDetect(words)(message.content);
        if (!hit) return;

        if (message.deletable) {
            await message.delete().catch(e => {
                if (e.code !== 10008) console.warn('Delete failed:', e.message); // 10008 = already gone
            });
        } else {
            console.warn(`Can't delete in #${message.channel?.name}: missing Manage Messages?`);
        }

        const dmStatus = await sendFilterDM(message);

        let timedOut = false;

        if (FILTER.timeout.enabled && message.member?.moderatable) {
            const strikeKey = `${message.guild.id}:${message.author.id}`;
            if (recordStrike(strikeKey) >= FILTER.timeout.strikes) {
                await message.member
                    .timeout(FILTER.timeout.durationMs, 'Repeated use of a filtered word')
                    .then(() => {
                        timedOut = true;
                        strikes.delete(strikeKey);
                    })
                    .catch(e => console.warn('Timeout failed:', e.message));
            }
        }

        await sendFilterLog(message, hit, dmStatus, timedOut);
    } catch (err) {
        console.error('Word filter error:', err);
    }
}

client.on(Events.MessageCreate, message => handleFilteredMessage(message));

client.on(Events.MessageUpdate, (oldMessage, newMessage) => {
    if (!oldMessage.partial && !newMessage.partial && oldMessage.content === newMessage.content) return;

    handleFilteredMessage(newMessage);
});