// Saves a role / roles / channel / user pick. customId: settings_set:<category>:<field>
const { REGISTRY } = require("../utils/settingsRegistry");
const { categoryCard } = require("../utils/settingsUi");
const { set, isAdmin } = require("../utils/settings");
const { respond, V2 } = require("../utils/ui");

const PICKER_TYPES = ["role", "roles", "channel", "user"];

module.exports = {
  customID: "settings_set",

  async execute(interaction) {
    if (!isAdmin(interaction)) return respond(interaction, "error", "Only administrators can change settings.");

    const [, catKey, fieldKey] = interaction.customId.split(":");
    const field = REGISTRY[catKey]?.fields[fieldKey];
    if (!field || !PICKER_TYPES.includes(field.type)) return respond(interaction, "error", "Unknown setting.");

    const value = field.type === "roles" ? [...interaction.values] : interaction.values[0];

    try {
      await set(interaction.guildId, catKey, fieldKey, value, interaction.user.id);

      return interaction.update({
        components: [categoryCard(interaction.guild, catKey, { flash: `✅ **${field.label}** updated.` })],
        flags: V2,
        allowedMentions: { parse: [] },
      });
    } catch (error) {
      console.error("[SETTINGS] Save failed:", error);
      return respond(interaction, "error", "I couldn't save that setting. Please try again.").catch(() => {});
    }
  },
};
