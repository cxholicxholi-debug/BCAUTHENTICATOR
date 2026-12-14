const { section } = require("./settings");
const { currentGuildId } = require("./context");

const DEFAULT_NAME = "British Columbia, Canada";

/** The community name shown in panels and cards. Each server can change it in /settings > Branding. */
const serverName = (guildId = currentGuildId()) => section("branding", guildId).serverName || DEFAULT_NAME;

module.exports = { DEFAULT_NAME, serverName };
