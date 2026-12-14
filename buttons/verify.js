const crypto = require("node:crypto");
const { MessageFlags } = require("discord.js");

const core = require("../utils/verifyCore");
const robloxOAuth = require("../utils/robloxOAuth");
const cooldowns = require("../utils/cooldowns");
const VerifyOAuth = require("../schemas/verifyOAuth");
const { respond } = require("../utils/ui");
const { present, linkStep } = require("../utils/verifyUI");

const LINK_LIFETIME_MS = 10 * 60 * 1000;

module.exports = {
  customID: "verify",

  async execute(interaction) {
    const { guild, user } = interaction;
    const config = await core.getConfig(guild.id);

    if (!config) return respond(interaction, "error", "Verification isn't set up on this server.");
    if (!config.Enabled) return respond(interaction, "info", "Verification is paused right now. Check back soon.");
    if (interaction.member.roles.cache.has(config.Role)) {
      return respond(interaction, "info", "You're already verified. Press **Update my roles** to refresh your roles.");
    }
    if (!robloxOAuth.isConfigured()) {
      return respond(interaction, "error", "Roblox sign-in isn't set up for this bot yet. Please tell the bot owner.");
    }

    const key = `oauth:${guild.id}:${user.id}`;
    if (cooldowns.has(key)) return respond(interaction, "warn", "Slow down. Wait a few seconds, then press **Verify** again.");
    cooldowns.add(key, 5000);

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      const { state, verifier, challenge } = robloxOAuth.newSession();
      const expiresAt = new Date(Date.now() + LINK_LIFETIME_MS);

      // Pressing Verify again replaces the old link, so only the newest one works
      await VerifyOAuth.deleteMany({ Guild: guild.id, User: user.id });
      await VerifyOAuth.create({
        State: state,
        Guild: guild.id,
        User: user.id,
        Verifier: verifier,
        AppId: interaction.applicationId,
        Token: interaction.token,
        ExpiresAt: expiresAt,
      });

      return present(interaction, linkStep({ url: robloxOAuth.authorizeUrl({ state, challenge }), expiresAt }));
    } catch (error) {
      console.error("Verify start error:", error);
      return respond(interaction, "error", "Something went wrong starting verification. Try again shortly.");
    }
  },
};