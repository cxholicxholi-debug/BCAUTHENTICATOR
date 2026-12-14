const {
  ContainerBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  SeparatorSpacingSize,
} = require("discord.js");

const { COLORS, text, divider } = require("./ui");
const { listTypes } = require("./ticketConfig");

/** Public panel. Each ticket type is a row with its button on the right. */
function ticketPanel(guild) {
  const container = new ContainerBuilder().setAccentColor(COLORS.brand);

  const header = [
    text("## 🎫 Support Center"),
    text("Pick the option that fits and a private channel will be opened for you. Staff will be with you shortly."),
  ];

  const iconURL = guild.iconURL({ extension: "png" });
  if (iconURL) {
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(...header)
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(iconURL))
    );
  } else {
    container.addTextDisplayComponents(...header);
  }

  container.addSeparatorComponents(divider(SeparatorSpacingSize.Large));

  const types = listTypes(guild.id);

  // Dividers between options only while the message stays under Discord's 40-component limit
  const spaced = types.length <= 8;

  types.forEach((t, i) => {
    container.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(text(`### ${t.emoji} ${t.label}\n${t.description}`))
        .setButtonAccessory(
          new ButtonBuilder().setCustomId(t.customId).setLabel("Open").setStyle(t.buttonStyle)
        )
    );
    if (spaced && i < types.length - 1) container.addSeparatorComponents(divider());
  });

  return container
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text("-# One open ticket per category · Please don't ping staff"));
}

/** The card inside each ticket channel. Rebuilt on claim and close. */
function ticketCard({ type, userId, createdAt = new Date(), claimedBy = null, closedBy = null }) {
  const closed = Boolean(closedBy);
  const ts = Math.floor(new Date(createdAt).getTime() / 1000);

  const status = closed
    ? `🔒 Closed by <@${closedBy}>`
    : claimedBy
      ? `🟢 Claimed by <@${claimedBy}>`
      : "🟡 Waiting for staff";

  const claim = new ButtonBuilder()
    .setCustomId("ticket_claim")
    .setLabel(claimedBy ? "Claimed" : "Claim")
    .setEmoji("🟢")
    .setStyle(claimedBy || closed ? ButtonStyle.Secondary : ButtonStyle.Success)
    .setDisabled(Boolean(claimedBy) || closed);

  const close = new ButtonBuilder()
    .setCustomId("ticket_close")
    .setLabel("Close")
    .setEmoji("🔒")
    .setStyle(ButtonStyle.Danger)
    .setDisabled(closed);

  return new ContainerBuilder()
    .setAccentColor(closed ? COLORS.muted : type.color)
    .addTextDisplayComponents(
      text(`## ${type.emoji} ${type.label}`),
      text(`Hello <@${userId}>! Your ticket has been created and <@&${type.roleId}> will assist you shortly.`)
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(
      text([`**Opened by** <@${userId}>`, `**Status** ${status}`].join("\n")),
      text("Describe your issue in as much detail as you can while you wait.")
    )
    .addSeparatorComponents(divider())
    .addActionRowComponents(new ActionRowBuilder().addComponents(claim, close))
    .addTextDisplayComponents(text(`-# Ticket System · Opened <t:${ts}:R>`));
}

function closeConfirm(delaySeconds) {
  return new ContainerBuilder()
    .setAccentColor(COLORS.error)
    .addTextDisplayComponents(
      text("### Close this ticket?"),
      text(`The channel will be deleted ${delaySeconds} seconds after you confirm. This can't be undone.`)
    )
    .addSeparatorComponents(divider())
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("ticket_close_confirm")
          .setLabel("Close ticket")
          .setEmoji("🔒")
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId("ticket_close_cancel")
          .setLabel("Cancel")
          .setStyle(ButtonStyle.Secondary)
      )
    );
}

function closedCard({ closedBy, deleteAt }) {
  return new ContainerBuilder()
    .setAccentColor(COLORS.muted)
    .addTextDisplayComponents(
      text("### 🔒 Ticket closed"),
      text(`Closed by <@${closedBy}>. This channel will be deleted <t:${Math.floor(deleteAt / 1000)}:R>.`)
    );
}

function claimedCard({ ownerId, claimerId }) {
  return new ContainerBuilder()
    .setAccentColor(COLORS.success)
    .addTextDisplayComponents(text(`🟢 <@${ownerId}>, your ticket has been claimed by <@${claimerId}>.`));
}

module.exports = { ticketPanel, ticketCard, closeConfirm, closedCard, claimedCard };