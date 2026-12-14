// Saves a typed text/number setting. customId: settings_modal:<category>:<field>
const { REGISTRY, parseValue } = require("../utils/settingsRegistry");
const { categoryCard } = require("../utils/settingsUi");
const { set, isAdmin } = require("../utils/settings");
const { respond, V2, EPHEMERAL_V2 } = require("../utils/ui");

module.exports = {
  customID: "settings_modal",

  async execute(interaction) {
    if (!isAdmin(interaction)) return respond(interaction, "error", "Only administrators can change settings.");

    const [, catKey, fieldKey] = interaction.customId.split(":");
    const field = REGISTRY[catKey]?.fields[fieldKey];
    if (!field) return respond(interaction, "error", "Unknown setting.");

    const parsed = parseValue(field, interaction.fields.getTextInputValue("value").trim());
    if (parsed.error) return respond(interaction, "error", parsed.error);

    try {
      await set(interaction.guildId, catKey, fieldKey, parsed.value, interaction.user.id);

      const payload = {
        components: [categoryCard(interaction.guild, catKey, { flash: `✅ **${field.label}** updated.` })],
        allowedMentions: { parse: [] },
      };

      // The modal was opened from the settings message, so edit it in place
      return interaction.isFromMessage()
        ? interaction.update({ ...payload, flags: V2 })
        : interaction.reply({ ...payload, flags: EPHEMERAL_V2 });
    } catch (error) {
      console.error("[SETTINGS] Save failed:", error);
      return respond(interaction, "error", "I couldn't save that setting. Please try again.").catch(() => {});
    }
  },
};
