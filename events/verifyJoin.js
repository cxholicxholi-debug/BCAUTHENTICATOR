const { Events } = require("discord.js");
const VerifiedUsers = require("../schemas/verifiedUsers"); // adjust path if needed

const core = require("../utils/verifyCore");
const { logCard, sendLog } = require("../utils/verifyUI");

module.exports = {
  name: Events.GuildMemberAdd,

  async execute(client, member) {
    if (member.user.bot) return;

    const config = await core.getConfig(member.guild.id);
    if (!config?.Enabled) return;

    // Try to restore previous verification
    const restored = await core.handleJoin(member, config);

    if (restored) {
      await sendLog(
        member.guild,
        config,
        logCard({
          title: "♻️ Verification restored",
          color: 0x5865f2,
          discordId: member.id,
          robloxId: restored.RobloxId,
          robloxName: restored.Username,
          extra: ["Rejoined the server, so their roles were given back."],
        })
      );
      return;
    }

    // User is not verified → check if they somehow have the Verified role
    await handleInvalidVerifiedRole(member, config);
  },
};

/**
 * If a member has the Verified role but is NOT in the verifiedUsers collection,
 * strip all roles, give Unverified, ping them, and DM them.
 */
async function handleInvalidVerifiedRole(member, config) {
  const verifiedRoleId = config.VerifiedRoleId || config.VerifiedRole;
  const unverifiedRoleId = config.UnverifiedRoleId || config.UnverifiedRole;
  const verificationChannelId =
    config.VerificationChannelId || config.ChannelId || config.VerificationChannel;

  if (!verifiedRoleId || !unverifiedRoleId) return;

  // Only act if they currently have the Verified role
  if (!member.roles.cache.has(verifiedRoleId)) return;

  // Double-check they're not actually verified in the database
  const isVerified = await VerifiedUsers.exists({
    Guild: member.guild.id,
    User: member.id,
  });

  if (isVerified) return; // They are legitimately verified

  // === Action: remove all roles + give Unverified ===
  try {
    // 1. Remove every role
    await member.roles.set([]);

    // 2. Add Unverified role (only if missing)
    if (!member.roles.cache.has(unverifiedRoleId)) {
      await member.roles.add(unverifiedRoleId);
    }

    // 3. Ping in Verification channel
    const channel = member.guild.channels.cache.get(verificationChannelId);
    if (channel?.isTextBased()) {
      await channel.send({
        content: `${member} You currently have the **Verified** role but you are **not** verified. Please complete verification.`,
      });
    }

    // 4. DM the user
    try {
      await member.send(
        `Hey ${member.user.username},\n\n` +
          `You were found with the **Verified** role in **${member.guild.name}**, but you are not verified in our system.\n\n` +
          `All of your roles have been removed and you have been given the Unverified role.\n` +
          `Please go to the verification channel and verify to regain access.`
      );
    } catch {
      // DMs closed — ignore
    }

    // Log it
    await sendLog(
      member.guild,
      config,
      logCard({
        title: "⚠️ Invalid Verified Role Removed",
        color: 0xed4245,
        discordId: member.id,
        extra: [
          "User had the Verified role but was not found in the verifiedUsers database.",
          "All roles removed → Unverified role applied.",
          "Pinged in verification channel + DM sent.",
        ],
      })
    );
  } catch (err) {
    console.error(`[Verify] Failed to clean invalid verified role for ${member.id}:`, err);
  }
}

// ====================== STARTUP CHECK ======================
// Call this from your ClientReady event

module.exports.runStartupCheck = async (client) => {
  console.log("[Verify] Running startup verification cleanup...");

  for (const guild of client.guilds.cache.values()) {
    const config = await core.getConfig(guild.id);
    if (!config?.Enabled) continue;

    const verifiedRoleId = config.VerifiedRoleId || config.VerifiedRole;
    if (!verifiedRoleId) continue;

    try {
      // Fetch all members (requires GuildMembers intent)
      await guild.members.fetch();

      for (const member of guild.members.cache.values()) {
        if (member.user.bot) continue;
        if (!member.roles.cache.has(verifiedRoleId)) continue;

        // Check database
        const isVerified = await VerifiedUsers.exists({
          Guild: guild.id,
          User: member.id,
        });

        if (!isVerified) {
          await handleInvalidVerifiedRole(member, config);
        }
      }
    } catch (err) {
      console.error(`[Verify] Startup check failed for guild ${guild.id}:`, err);
    }
  }

  console.log("[Verify] Startup verification cleanup finished.");
};