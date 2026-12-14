const { MessageFlags } = require("discord.js");

const roblox = require("../utils/roblox");
const core = require("../utils/verifyCore");
const cooldowns = require("../utils/cooldowns");
const { respond } = require("../utils/ui");
const { present, syncCard } = require("../utils/verifyUI");

module.exports = {
  customID: "verify_update",

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const { guild, user, member } = interaction;
    const key = `update:${guild.id}:${user.id}`;

    if (cooldowns.has(key)) return respond(interaction, "warn", "You can update once a minute. Try again shortly.");

    const config = await core.getConfig(guild.id);
    if (!config?.Enabled) return respond(interaction, "error", "Verification isn't available right now.");

    cooldowns.add(key, 60_000);

    return core.withLock(
      `update:${guild.id}:${user.id}`,
      async () => {
        try {
          const result = await core.syncMember({ guild, member, config });
          const avatar = await roblox.getAvatar(result.profile.id);
          return present(interaction, syncCard({ result, avatar }));
        } catch (err) {
          if (err instanceof core.VerifyError) {
            return respond(interaction, "error", `${err.message} If you haven't verified yet, press **Verify**.`);
          }
          if (err instanceof roblox.RobloxError) return respond(interaction, "error", roblox.describeError(err));
          console.error("Verify update error:", err);
          return respond(interaction, "error", "Couldn't update your roles. Try again shortly.");
        }
      },
      () => respond(interaction, "warn", "Already updating. Give it a second.")
    );
  },
};