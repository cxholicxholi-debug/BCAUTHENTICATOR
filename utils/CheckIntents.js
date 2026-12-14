// checkIntents.js
// discord.js v14.17+ | Node 20+ | CommonJS
const { GatewayIntentBits: F, IntentsBitField } = require('discord.js');

// GuildEmojisAndStickers was renamed GuildExpressions; fall back for older versions
const EXPRESSIONS = F.GuildExpressions ?? F.GuildEmojisAndStickers;

// Event name -> intents where ANY ONE is enough
const REQUIRED_INTENTS = {
    // Guilds
    guildCreate: [F.Guilds],
    guildUpdate: [F.Guilds],
    guildDelete: [F.Guilds],
    channelCreate: [F.Guilds],
    channelUpdate: [F.Guilds],
    channelDelete: [F.Guilds],
    channelPinsUpdate: [F.Guilds, F.DirectMessages],
    threadCreate: [F.Guilds],
    threadUpdate: [F.Guilds],
    threadDelete: [F.Guilds],
    threadListSync: [F.Guilds],
    threadMemberUpdate: [F.Guilds],
    threadMembersUpdate: [F.Guilds, F.GuildMembers],
    stageInstanceCreate: [F.Guilds],
    stageInstanceUpdate: [F.Guilds],
    stageInstanceDelete: [F.Guilds],

    // Members (privileged)
    guildMemberAdd: [F.GuildMembers],
    guildMemberUpdate: [F.GuildMembers],
    guildMemberRemove: [F.GuildMembers],

    // Moderation
    guildAuditLogEntryCreate: [F.GuildModeration],
    guildBanAdd: [F.GuildModeration],
    guildBanRemove: [F.GuildModeration],

    // Expressions (v14 event names: emoji*, sticker*)
    emojiCreate: [EXPRESSIONS],
    emojiUpdate: [EXPRESSIONS],
    emojiDelete: [EXPRESSIONS],
    stickerCreate: [EXPRESSIONS],
    stickerUpdate: [EXPRESSIONS],
    stickerDelete: [EXPRESSIONS],

    // Integrations, webhooks, invites
    guildIntegrationsUpdate: [F.GuildIntegrations],
    webhookUpdate: [F.GuildWebhooks],
    webhooksUpdate: [F.GuildWebhooks], // deprecated alias of webhookUpdate
    inviteCreate: [F.GuildInvites],
    inviteDelete: [F.GuildInvites],

    // Voice and presence (presence is privileged)
    voiceStateUpdate: [F.GuildVoiceStates],
    presenceUpdate: [F.GuildPresences],

    // Messages
    messageCreate: [F.GuildMessages, F.DirectMessages],
    messageUpdate: [F.GuildMessages, F.DirectMessages],
    messageDelete: [F.GuildMessages, F.DirectMessages],
    messageDeleteBulk: [F.GuildMessages],

    // Reactions
    messageReactionAdd: [F.GuildMessageReactions, F.DirectMessageReactions],
    messageReactionRemove: [F.GuildMessageReactions, F.DirectMessageReactions],
    messageReactionRemoveAll: [F.GuildMessageReactions, F.DirectMessageReactions],
    messageReactionRemoveEmoji: [F.GuildMessageReactions, F.DirectMessageReactions],

    // Typing
    typingStart: [F.GuildMessageTyping, F.DirectMessageTyping],

    // Polls (supported since discord.js 14.17)
    messagePollVoteAdd: [F.GuildMessagePolls, F.DirectMessagePolls],
    messagePollVoteRemove: [F.GuildMessagePolls, F.DirectMessagePolls],

    // Scheduled events
    guildScheduledEventCreate: [F.GuildScheduledEvents],
    guildScheduledEventUpdate: [F.GuildScheduledEvents],
    guildScheduledEventDelete: [F.GuildScheduledEvents],
    guildScheduledEventUserAdd: [F.GuildScheduledEvents],
    guildScheduledEventUserRemove: [F.GuildScheduledEvents],

    // AutoMod
    autoModerationRuleCreate: [F.AutoModerationConfiguration],
    autoModerationRuleUpdate: [F.AutoModerationConfiguration],
    autoModerationRuleDelete: [F.AutoModerationConfiguration],
    autoModerationActionExecution: [F.AutoModerationExecution],
};

// These must also be switched on in the Developer Portal (Bot tab)
const PRIVILEGED = [F.GuildMembers, F.GuildPresences, F.MessageContent];

const intentName = (bit) => new IntentsBitField(bit).toArray()[0] ?? `unknown(${bit})`;

/**
 * Warns about events with listeners whose gateway intents aren't enabled.
 * Returns a Map of "IntentA or IntentB" -> [event names], empty if all is well.
 */
module.exports = function checkIntents(client) {
    const intents = client.options.intents; // already an IntentsBitField, no bigint juggling
    const missing = new Map();

    // eventNames() is the public EventEmitter API (the original poked at the private client._events)
    for (const event of client.eventNames()) {
        const accepted = REQUIRED_INTENTS[event];
        if (!accepted) continue; // custom event or one with no intent requirement

        if (accepted.some((bit) => intents.has(bit))) continue;

        const label = accepted.map(intentName).join(' or ');
        missing.set(label, [...(missing.get(label) ?? []), event]);
    }

    for (const [label, events] of missing) {
        console.error(`[INTENTS] Missing ${label} for: ${events.join(', ')}`);
    }

    // Soft warnings that aren't errors but cause confusing behavior
    if (client.eventNames().includes('messageCreate') && !intents.has(F.MessageContent)) {
        console.warn('[INTENTS] messageCreate is used without MessageContent: message.content will be empty except for DMs and mentions.');
    }

    const privilegedOn = PRIVILEGED.filter((bit) => intents.has(bit)).map(intentName);
    if (privilegedOn.length) {
        console.info(`[INTENTS] Privileged intents requested (enable in Developer Portal): ${privilegedOn.join(', ')}`);
    }

    return missing;
};