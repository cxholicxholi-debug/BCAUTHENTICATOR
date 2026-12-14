// utils/staffPanel.js
// discord.js v14.19+ (Components V2)
const {
  ContainerBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  ButtonBuilder,
  ButtonStyle,
  SeparatorSpacingSize,
} = require("discord.js");

const { COLORS, text, divider } = require("./ui");

const accessory = (id, label, style, emoji) =>
  new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style);

function staffPanelCard(guild) {
  const title = text("## 🛡️ Staff Panel");
  const intro = text("Everything staff need in one place. Pick an option below.");

  const card = new ContainerBuilder().setAccentColor(COLORS.brand);

  // Thumbnail lives in a Section, so only use it when the guild has an icon
  const iconURL = guild?.iconURL({ extension: "png" });
  if (iconURL) {
    card.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(title, intro)
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(iconURL))
    );
  } else {
    card.addTextDisplayComponents(title, intro);
  }

  return card
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))

    // Game Ban
    .addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(
          text(
            [
              "### 🔨 Game Ban",
              "Submit a Roblox game ban. You'll fill in a private form and review everything before it's applied.",
              "-# Staff only · proof and reasons required",
            ].join("\n")
          )
        )
        .setButtonAccessory(accessory("gameban_start", "Game Ban", ButtonStyle.Danger, "🔨"))
    )

    .addSeparatorComponents(divider(SeparatorSpacingSize.Small))

    // LOA
    .addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(
          text(
            [
              "### 📋 Leave of Absence",
              "Need time away? Submit an LOA request with your name, position, reason and duration.",
              "-# Reviewed by management",
            ].join("\n")
          )
        )
        .setButtonAccessory(accessory("request_loa", "Request LOA", ButtonStyle.Primary, "📋"))
    )

    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text(`-# Staff Panel • <t:${Math.floor(Date.now() / 1000)}:f>`));
}

module.exports = { staffPanelCard };