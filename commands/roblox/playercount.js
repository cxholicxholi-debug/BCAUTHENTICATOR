// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  ContainerBuilder,
  SectionBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");

const { credsOrReply } = require("../../utils/robloxCreds");
const { section } = require("../../utils/settings");
const { COLORS, text, respond, V2 } = require("../../utils/ui");

const CACHE_MS = 30_000; // Roblox rate limits this endpoint, and everyone runs this command at the same time
const cached = new Map(); // universeId -> { at, game }

function formatNumber(num) {
  if (num === null || num === undefined) return "0";
  if (num >= 1_000_000_000) return (num / 1_000_000_000).toFixed(1).replace(/\.0$/, "") + "B";
  if (num >= 1_000_000) return (num / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (num >= 1_000) return (num / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
  return num.toString();
}

async function getGame(UNIVERSE_ID) {
  const hit = cached.get(UNIVERSE_ID);
  if (hit?.game && Date.now() - hit.at < CACHE_MS) return hit.game;

  // The universe ID is already in config.json, so there's no need to look it up from a place ID first
  const res = await fetch(`https://games.roblox.com/v1/games?universeIds=${UNIVERSE_ID}`, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Roblox responded ${res.status}`);

  const game = (await res.json()).data?.[0];
  if (game) cached.set(UNIVERSE_ID, { at: Date.now(), game });
  return game;
}

module.exports = {
  data: new SlashCommandBuilder().setName("playercount").setDescription("Get live Roblox player count"),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const creds = await credsOrReply(interaction, { needKey: false });
    if (!creds) return;

    try {
      const game = await getGame(creds.universeId);
      if (!game) return respond(interaction, "error", "Game data not found.");

      const card = new ContainerBuilder().setAccentColor(COLORS.brand);
      const info = text(
        [
          "## 🎮 Live Player Count",
          `**Game** ${game.name}`,
          `**Playing** ${game.playing.toLocaleString("en-US")}`,
          `**Visits** ${formatNumber(game.visits)}`,
        ].join("\n")
      );

      // The Join button reuses the link from the SSU settings
      const url = section("ssu").gameUrl;
      if (url) {
        card.addSectionComponents(
          new SectionBuilder()
            .addTextDisplayComponents(info)
            .setButtonAccessory(new ButtonBuilder().setLabel("Join").setEmoji("🎮").setStyle(ButtonStyle.Link).setURL(url))
        );
      } else {
        card.addTextDisplayComponents(info);
      }

      card.addTextDisplayComponents(text(`-# Updated <t:${Math.floor((cached.get(creds.universeId)?.at ?? Date.now()) / 1000)}:R>`));
      return interaction.editReply({ components: [card], flags: V2 });
    } catch (error) {
      console.error("[PLAYERCOUNT] Failed:", error.message);
      return respond(interaction, "error", "Failed to fetch the player count. Please try again.");
    }
  },
};
