// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  InteractionContextType,
  MessageFlags,
} = require("discord.js");
const axios = require("axios");

const { credsOrReply } = require("../../utils/robloxCreds");
const { lookupRobloxUser } = require("../../utils/gamebanSystem");
const { requireGameStaff, ROBLOX_NAME, modCard, sendModLog } = require("../../utils/guards");
const { COLORS, respond, V2 } = require("../../utils/ui");

const DATASTORE_NAME = "PatrolSystem_V1";

module.exports = {
  data: new SlashCommandBuilder()
    .setName("force-end-patrol")
    .setDescription("Force ends a staff member's current patrol")
    .setContexts(InteractionContextType.Guild)
    .addStringOption((option) =>
      option.setName("username").setDescription("The Roblox username").setMinLength(3).setMaxLength(20).setRequired(true)
    ),

  async execute(interaction) {
    // Without this, anyone in the server could end a staff member's patrol
    if (!(await requireGameStaff(interaction))) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const creds = await credsOrReply(interaction);
    if (!creds) return;
    const { universeId: UNIVERSE_ID, apiKey: API_KEY } = creds;

    const typed = interaction.options.getString("username", true).trim();
    if (!ROBLOX_NAME.test(typed)) {
      return respond(interaction, "error", "That isn't a valid Roblox username (3-20 letters, numbers or underscores).");
    }

    try {
      // Use Roblox's own spelling, because the datastore key is case-sensitive and must match the player's name in-game
      const robloxUser = await lookupRobloxUser(typed).catch(() => null);
      if (!robloxUser?.name) return respond(interaction, "error", `I couldn't find the Roblox user **${typed}**.`);

      const { member } = interaction;
      const nickname = member.nickname || interaction.user.globalName || interaction.user.username;
      const highestRole = member.roles.highest?.name || "Unknown Role";

      await axios.post(
        `https://apis.roblox.com/datastores/v1/universes/${UNIVERSE_ID}/standard-datastores/datastore/entries/entry`,
        {
          Username: robloxUser.name,
          DiscordNickname: nickname,
          DiscordRole: highestRole,
          Timestamp: Math.floor(Date.now() / 1000),
        },
        {
          params: { datastoreName: DATASTORE_NAME, entryKey: `ForceEnd_${robloxUser.name}` },
          headers: { "x-api-key": API_KEY, "Content-Type": "application/json" },
          timeout: 15_000,
        }
      );

      await interaction.editReply({
        components: [
          modCard({
            title: "⏹️ Force-end sent",
            color: COLORS.success,
            lines: [`**Roblox** [${robloxUser.name}](https://www.roblox.com/users/${robloxUser.id}/profile)`, "Their patrol will be ended shortly and they'll be notified."],
          }),
        ],
        flags: V2,
      });

      await sendModLog(
        interaction.client,
        modCard({
          title: "⏹️ Patrol Force-Ended",
          color: COLORS.warn,
          lines: [`**Roblox** ${robloxUser.name} (\`${robloxUser.id}\`)`, `**Moderator** ${interaction.user} (\`${interaction.user.id}\`)`],
          footer: `<t:${Math.floor(Date.now() / 1000)}:F>`,
        })
      );
    } catch (error) {
      console.error("[FORCE-END] Failed:", error.response?.data || error.message);
      const status = error.response?.status;
      return respond(
        interaction,
        "error",
        status === 401 || status === 403
          ? "Roblox rejected the API key. It needs DataStore write access for this experience."
          : "Failed to force end the patrol. Please try again."
      );
    }
  },
};
