const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  MessageFlags,
} = require("discord.js");

const COLORS = {
  brand: 0x5865f2,
  success: 0x57f287,
  error: 0xed4245,
  warn: 0xfee75c,
  info: 0x5865f2,
  muted: 0x4f545c,
};

const ICONS = { success: "✅", error: "❌", warn: "⚠️", info: "ℹ️" };

const V2 = MessageFlags.IsComponentsV2;
const EPHEMERAL_V2 = MessageFlags.Ephemeral | V2;

const text = (content) => new TextDisplayBuilder().setContent(content);

const divider = (spacing = SeparatorSpacingSize.Small) =>
  new SeparatorBuilder().setDivider(true).setSpacing(spacing);

function notice(type, message) {
  return new ContainerBuilder()
    .setAccentColor(COLORS[type] ?? COLORS.info)
    .addTextDisplayComponents(text(`${ICONS[type] ?? ""} ${message}`));
}

/** Reply if fresh, edit if already deferred/replied. Always V2, ephemeral when fresh. */
async function respond(interaction, type, message) {
  const components = [notice(type, message)];

  if (interaction.deferred || interaction.replied) {
    return interaction.editReply({ components, flags: V2 });
  }
  return interaction.reply({ components, flags: EPHEMERAL_V2 });
}

module.exports = { COLORS, V2, EPHEMERAL_V2, text, divider, notice, respond };