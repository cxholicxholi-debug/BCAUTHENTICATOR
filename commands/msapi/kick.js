// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  InteractionContextType,
  MessageFlags,
} = require("discord.js");

const messageSend = require("../../cloudmodules/cloud-api-ms.js");
const { COLORS, respond, V2 } = require("../../utils/ui");
const { credsOrReply } = require("../../utils/robloxCreds");
const { serverName } = require("../../utils/brand");
const { requireGameStaff, modCard, sendModLog } = require("../../utils/guards");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("kick")
    .setDescription("Kicks a Roblox ID from the game.")
    .setContexts(InteractionContextType.Guild)
    .addIntegerOption((option) =>
      option.setName("userid").setDescription("Target Roblox user id.").setMinValue(1).setRequired(true)
    )
    .addStringOption((option) => option.setName("reason").setDescription("Reason for the kick.").setMaxLength(200)),

  async execute(interaction) {
    // Without this, anyone in the server could kick players out of the game
    if (!(await requireGameStaff(interaction))) return;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (!(await credsOrReply(interaction))) return;

    const userId = interaction.options.getInteger("userid", true);
    const reason = interaction.options.getString("reason") ?? "No reason provided.";

    // Same payload the game's KickSignal listener already expects
    const content = JSON.stringify({ UserID: userId, Reason: reason, Author: interaction.user.username });

    try {
      const status = await messageSend(content, "KickSignal");

      await interaction.editReply({
        components: [
          modCard({
            title: "👢 Kick sent",
            color: COLORS.success,
            lines: [`**Roblox ID** \`${userId}\``, `**Kicked by** ${interaction.user}`],
            reason,
            footer: `${serverName(interaction.guildId)} Moderation · Roblox responded ${status}`,
          }),
        ],
        flags: V2,
        allowedMentions: { parse: [] },
      });

      await sendModLog(
        interaction.client,
        modCard({
          title: "👢 In-game Kick",
          color: COLORS.warn,
          lines: [`**Roblox ID** \`${userId}\``, `**Moderator** ${interaction.user} (\`${interaction.user.id}\`)`],
          reason,
          footer: `<t:${Math.floor(Date.now() / 1000)}:F>`,
        })
      );
    } catch (error) {
      // axios throws on 4xx/5xx, so the status is on error.response
      const status = error.response?.status;
      console.error("[KICK] Failed:", status ?? error.message);

      if (status === 401 || status === 403) {
        return respond(
          interaction,
          "error",
          "Roblox rejected the request. Make sure the API key can publish to Messaging Service and that this bot's IP is allowed on the key."
        );
      }
      return respond(interaction, "error", `The kick couldn't be sent${status ? ` (Roblox responded ${status})` : ""}. Please try again.`);
    }
  },
};
