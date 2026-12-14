// Handles settings_pick:home (choose a category) and settings_pick:<category> (choose a setting)
const { REGISTRY } = require("../utils/settingsRegistry");
const { categoryCard, fieldCard, buildSettingModal } = require("../utils/settingsUi");
const { get, isAdmin } = require("../utils/settings");
const { respond, V2 } = require("../utils/ui");

module.exports = {
  customID: "settings_pick",

  async execute(interaction) {
    if (!isAdmin(interaction)) return respond(interaction, "error", "Only administrators can change settings.");

    const scope = interaction.customId.split(":")[1];
    const choice = interaction.values[0];
    const { guild } = interaction;
    const options = { flags: V2, allowedMentions: { parse: [] } };

    if (scope === "home") {
      if (!REGISTRY[choice]) return respond(interaction, "error", "Unknown category.");
      return interaction.update({ components: [categoryCard(guild, choice)], ...options });
    }

    const field = REGISTRY[scope]?.fields[choice];
    if (!field) return respond(interaction, "error", "Unknown setting.");

    // Text and numbers are typed, everything else is picked from a list
    if (field.type === "number" || field.type === "text") {
      return interaction.showModal(buildSettingModal(scope, choice, get(scope, choice, guild.id)));
    }

    return interaction.update({ components: [fieldCard(guild, scope, choice)], ...options });
  },
};
