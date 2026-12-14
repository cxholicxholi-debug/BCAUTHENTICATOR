// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  MessageFlags,
} = require("discord.js");

const verifiedUsers = require("../../schemas/verifiedUsers");
const { section } = require("../../utils/settings");
const { COLORS, respond, notice, V2 } = require("../../utils/ui");
const { modCard } = require("../../utils/guards");

const BATCH = 100; // Roblox's batch lookup limit
const WORKERS = 5; // members updated at the same time

/** Roblox usernames for up to 100 ids in a single request (instead of one request per user). */
async function robloxNames(ids) {
  const res = await fetch("https://users.roblox.com/v1/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userIds: ids.map(Number), excludeBannedUsers: false }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Roblox responded ${res.status}`);

  const json = await res.json();
  return new Map((json.data ?? []).map((u) => [String(u.id), u.name]));
}

async function pool(items, size, worker) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (queue.length) await worker(queue.shift());
    })
  );
}

module.exports = {
  admin: true,
  data: new SlashCommandBuilder()
    .setName("force-update-nicknames")
    .setDescription("Updates all verified users' nicknames to their Roblox usernames")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
      return respond(interaction, "error", "Only administrators can use this command.");
    }

    const { guild } = interaction;
    const excluded = section("gameBan").maintainerId;

    // Only this server's verified users (the old code loaded every server's)
    const users = await verifiedUsers.find({ Guild: guild.id });
    if (!users.length) return respond(interaction, "error", "No verified users found.");

    const counts = { updated: 0, unchanged: 0, skipped: 0, failed: 0 };

    for (let i = 0; i < users.length; i += BATCH) {
      const chunk = users.slice(i, i + BATCH);

      await interaction.editReply({
        components: [notice("info", `🔄 Updating nicknames… **${Math.min(i + BATCH, users.length)}/${users.length}**`)],
        flags: V2,
      }).catch(() => {});

      let names;
      try {
        names = await robloxNames(chunk.map((u) => u.RobloxId));
      } catch (error) {
        console.error("[NICKNAMES] Roblox lookup failed:", error.message);
        counts.failed += chunk.length;
        continue;
      }

      await pool(chunk, WORKERS, async (data) => {
        if (data.User === excluded) return void counts.skipped++;

        const name = names.get(String(data.RobloxId));
        if (!name) return void counts.failed++;

        const member = await guild.members.fetch(data.User).catch(() => null);
        if (!member) return void counts.skipped++; // left the server
        if (member.nickname === name) return void counts.unchanged++;
        if (!member.manageable) return void counts.skipped++; // above the bot, or the owner

        try {
          await member.setNickname(name.slice(0, 32), "Roblox username sync");
          counts.updated++;
        } catch {
          counts.failed++;
        }
      });
    }

    return interaction.editReply({
      components: [
        modCard({
          title: "✅ Nickname sync finished",
          color: counts.failed ? COLORS.warn : COLORS.success,
          lines: [
            `✔️ **Updated** ${counts.updated}`,
            `➖ **Already correct** ${counts.unchanged}`,
            `⏭️ **Skipped** ${counts.skipped} (left the server, or I can't manage them)`,
            `❌ **Failed** ${counts.failed}`,
          ],
        }),
      ],
      flags: V2,
    });
  },
};
