// settings_btn:back:<home|category>  and  settings_btn:clear:<category>:<field>
const { REGISTRY } = require("../utils/settingsRegistry");
const { homeCard, categoryCard } = require("../utils/settingsUi");
const { set, isAdmin } = require("../utils/settings");
const { respond, V2 } = require("../utils/ui");

module.exports = {
  customID: "settings_btn",

  async execute(interaction) {
    if (!isAdmin(interaction)) return respond(interaction, "error", "Only administrators can change settings.");

    const [, action, catKey, fieldKey] = interaction.customId.split(":");
    const { guild } = interaction;
    const options = { flags: V2, allowedMentions: { parse: [] } };

    if (action === "back") {
      const card = catKey === "home" ? homeCard(guild) : REGISTRY[catKey] && categoryCard(guild, catKey);
      if (!card) return respond(interaction, "error", "Unknown category.");
      return interaction.update({ components: [card], ...options });
    }

    if (action === "clear") {
      const field = REGISTRY[catKey]?.fields[fieldKey];
      if (!field) return respond(interaction, "error", "Unknown setting.");

      try {
        // null means "deliberately empty", so it also hides any old value left in config.json
        await set(interaction.guildId, catKey, fieldKey, field.type === "roles" ? [] : null, interaction.user.id);

        return interaction.update({
          components: [categoryCard(guild, catKey, { flash: `🧹 **${field.label}** cleared.` })],
          ...options,
        });
      } catch (error) {
        console.error("[SETTINGS] Clear failed:", error);
        return respond(interaction, "error", "I couldn't clear that setting. Please try again.").catch(() => {});
      }
    }

    return respond(interaction, "error", "Unknown action.");
  },
};
