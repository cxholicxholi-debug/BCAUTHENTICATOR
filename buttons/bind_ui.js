// bind_ui:page:<n> (pagination) and bind_ui:clearok / bind_ui:clearcancel (clear confirmation)
const { PermissionFlagsBits } = require("discord.js");

const bindSchema = require("../schemas/groupBinds");
const { bindViewCard } = require("../utils/bindUi");
const { respond, notice, V2 } = require("../utils/ui");

module.exports = {
  customID: "bind_ui",

  async execute(interaction) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles)) {
      return respond(interaction, "error", "You need the Manage Roles permission to manage binds.");
    }

    const [, action, arg] = interaction.customId.split(":");
    const options = { flags: V2, allowedMentions: { parse: [] } };

    if (action === "page") {
      const card = await bindViewCard(interaction.guildId, Number(arg) || 0);
      if (!card) return interaction.update({ components: [notice("info", "No binds set.")], flags: V2 });
      return interaction.update({ components: [card], ...options });
    }

    if (action === "clearok") {
      const { modifiedCount } = await bindSchema.updateOne({ Guild: interaction.guildId }, { $set: { Binds: [] } });
      return interaction.update({
        components: [notice(modifiedCount ? "success" : "info", modifiedCount ? "All binds cleared." : "There were no binds to clear.")],
        flags: V2,
      });
    }

    if (action === "clearcancel") {
      return interaction.update({ components: [notice("info", "Cancelled. Nothing was changed.")], flags: V2 });
    }

    return respond(interaction, "error", "Unknown action.");
  },
};
