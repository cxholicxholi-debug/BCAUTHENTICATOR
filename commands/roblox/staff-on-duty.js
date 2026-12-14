// discord.js v14.19+ (Components V2)
const { SlashCommandBuilder, ContainerBuilder } = require("discord.js");
const axios = require("axios");

const { credsOrReply } = require("../../utils/robloxCreds");
const { COLORS, text, divider, respond, V2 } = require("../../utils/ui");

const DATASTORE_NAME = "PatrolSystem_V1";
const MAX_LISTED = 20; // keeps the message inside Discord's size limit

const pad = (n) => String(n).padStart(2, "0");

function onDuty(start) {
  const duration = Math.max(0, Math.floor(Date.now() / 1000) - start);
  return `${pad(Math.floor(duration / 3600))}:${pad(Math.floor((duration % 3600) / 60))}:${pad(duration % 60)}`;
}

module.exports = {
  data: new SlashCommandBuilder().setName("current-on-duty").setDescription("Shows all staff currently on patrol"),

  async execute(interaction) {
    await interaction.deferReply();

    const creds = await credsOrReply(interaction);
    if (!creds) return;
    const { universeId: UNIVERSE_ID, apiKey: API_KEY } = creds;

    try {
      const response = await axios.get(
        `https://apis.roblox.com/datastores/v1/universes/${UNIVERSE_ID}/standard-datastores/datastore/entries/entry`,
        {
          params: { datastoreName: DATASTORE_NAME, entryKey: "ActivePatrols" },
          headers: { "x-api-key": API_KEY },
          timeout: 15_000,
        }
      );

      const entries = Object.entries(response.data || {});
      if (!entries.length) return respond(interaction, "success", "No staff are currently on patrol.");

      // Longest on duty first
      entries.sort(([, a], [, b]) => (a.StartTime ?? 0) - (b.StartTime ?? 0));

      const card = new ContainerBuilder()
        .setAccentColor(COLORS.success)
        .addTextDisplayComponents(text(`## 🟢 Currently On Duty (${entries.length})`))
        .addSeparatorComponents(divider());

      for (const [userId, data] of entries.slice(0, MAX_LISTED)) {
        card.addTextDisplayComponents(
          text(
            [
              `**${data.Username ?? "Unknown"}** · \`${userId}\``,
              data.StartTime
                ? `Started <t:${data.StartTime}:R> · On duty \`${onDuty(data.StartTime)}\``
                : "Start time unknown",
            ].join("\n")
          )
        );
      }
      if (entries.length > MAX_LISTED) card.addTextDisplayComponents(text(`*…and ${entries.length - MAX_LISTED} more.*`));

      card.addTextDisplayComponents(text("-# Staff Patrol System"));
      return interaction.editReply({ components: [card], flags: V2 });
    } catch (error) {
      if (error.response?.status === 404) return respond(interaction, "success", "No staff are currently on patrol.");

      console.error("[ON-DUTY] Failed:", error.response?.data || error.message);
      return respond(interaction, "error", "Failed to fetch active patrols. Check the console for details.");
    }
  },
};
