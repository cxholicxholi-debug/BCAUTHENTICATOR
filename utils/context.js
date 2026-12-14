// Remembers which server the code is currently working for, so settings lookups
// like section("tickets") automatically use the right server's settings.
const { AsyncLocalStorage } = require("node:async_hooks");

const als = new AsyncLocalStorage();

/** Runs fn with guildId as the current server. */
const runWithGuild = (guildId, fn) => (guildId ? als.run({ guildId }, fn) : fn());

/** The server the current interaction/event belongs to (undefined outside of one). */
const currentGuildId = () => als.getStore()?.guildId;

module.exports = { runWithGuild, currentGuildId };
