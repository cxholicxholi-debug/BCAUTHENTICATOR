// utils/loaUi.js
// discord.js v14.19+ (Components V2)
const {
  ContainerBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  SeparatorSpacingSize,
} = require("discord.js");

const { COLORS, text, divider } = require("./ui");

const PENDING = "🟡 Pending review";

const shorten = (value, max = 900) => {
  const s = String(value ?? "").trim() || "Not provided";
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

/** The request card staff see. The requester's ID is carried in the button IDs, so no state is needed. */
function requestCard({ userId, name, position, reason, duration }) {
  return new ContainerBuilder()
    .setAccentColor(0xf0b232)
    .addTextDisplayComponents(
      text("## 📋 Leave of Absence Request"),
      text(`**Requester** <@${userId}> (\`${userId}\`)\n**Status** ${PENDING}`)
    )
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(
      text(`**Name** ${shorten(name, 100)}\n**Position** ${shorten(position, 100)}\n**Duration** ${shorten(duration, 100)}`),
      text(`### Reason\n${shorten(reason)}`)
    )
    .addSeparatorComponents(divider())
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`loa_approve:${userId}`).setLabel("Approve").setEmoji("✅").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`loa_decline:${userId}`).setLabel("Decline").setEmoji("❌").setStyle(ButtonStyle.Danger)
      )
    )
    .addTextDisplayComponents(text(`-# Submitted <t:${Math.floor(Date.now() / 1000)}:R>`));
}

/** DM sent to the requester. */
function resultCard(approved, guildName, reviewerId) {
  return new ContainerBuilder()
    .setAccentColor(approved ? COLORS.success : COLORS.error)
    .addTextDisplayComponents(
      text(`## ${approved ? "✅ LOA Approved" : "❌ LOA Declined"}`),
      text(`Your Leave of Absence request in **${guildName}** has been **${approved ? "approved" : "declined"}**.\n\n**Reviewed by** <@${reviewerId}>`)
    );
}

module.exports = { PENDING, requestCard, resultCard };