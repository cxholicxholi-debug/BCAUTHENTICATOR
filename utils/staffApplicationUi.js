const {
  ContainerBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  SeparatorSpacingSize,
} = require("discord.js");

const { COLORS, text, divider } = require("./ui");

const { serverName } = require("./brand");
const NO_REFERENCE = "No reference provided";

// V2 messages allow ~4000 characters of text in total, so every answer is capped
const LIMITS = { answer: 1000, reference: 700 };

const shorten = (value, max) => {
  const s = String(value ?? "").trim() || "Not provided";
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

const IMAGE_EXT = /\.(png|jpe?g|gif|webp)(\?.*)?$/i;
const DISCORD_CDN = /^https:\/\/(cdn|media)\.discordapp\.(com|net)\//i;
const isImageUrl = (url) => IMAGE_EXT.test(url) || DISCORD_CDN.test(url);

function referenceText(ref) {
  if (!ref || ref === NO_REFERENCE) return "None provided";
  return `[Open reference](${ref})`;
}

function imageGallery(ref) {
  if (!ref || ref === NO_REFERENCE || !isImageUrl(ref)) return null;
  return new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(ref));
}

const button = (id, label, style, emoji) => {
  const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
  if (emoji) b.setEmoji(emoji);
  return b;
};

const cancelButton = () => button("suggestion_cancel", "Cancel", ButtonStyle.Danger);

/* ---------- member form ---------- */

/** Shown while a section is still missing or needs fixing. */
function progressCard({ steps, done, next }) {
  const lines = steps.map((s, i) => {
    const mark = done.includes(i) ? "✅" : i === next ? "👉" : "⬜";
    return `${mark} **${i + 1}. ${s.title}**`;
  });

  const row = new ActionRowBuilder().addComponents(
    ...steps.map((s, i) =>
      button(
        `suggestion_step:${i}`,
        done.includes(i) ? `Edit: ${s.title}` : `${i + 1}. ${s.title}`,
        done.includes(i) ? ButtonStyle.Secondary : ButtonStyle.Primary
      )
    ),
    cancelButton()
  );

  return new ContainerBuilder()
    .setAccentColor(COLORS.brand)
    .addTextDisplayComponents(
      text(`## 💡 ${serverName()} Suggestion`),
      text("Fill in the form below. You'll get a chance to review everything before it's sent.")
    )
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(text(lines.join("\n")))
    .addSeparatorComponents(divider())
    .addActionRowComponents(row)
    .addTextDisplayComponents(text("-# Your progress is saved for 1 hour"));
}

/** Shown once everything is filled in: the answers plus Submit. */
function summaryCard({ steps, answers }) {
  const a = answers;

  const card = new ContainerBuilder()
    .setAccentColor(COLORS.success)
    .addTextDisplayComponents(
      text("## ✅ Ready to submit"),
      text("Check your answers below. Nothing is sent until you press **Submit Suggestion**.")
    )
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(
      text(`### Your suggestion\n${shorten(a.suggestion, LIMITS.answer)}`),
      text(`### How it will improve the community\n${shorten(a.improvement, LIMITS.answer)}`),
      text(`### Photo reference\n${referenceText(a.reference)}`)
    );

  const gallery = imageGallery(a.reference);
  if (gallery) card.addMediaGalleryComponents(gallery);

  return card
    .addSeparatorComponents(divider())
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        button("suggestion_submit", "Submit Suggestion", ButtonStyle.Success, "📨"),
        ...steps.map((s, i) => button(`suggestion_step:${i}`, "Edit", ButtonStyle.Secondary, "✏️")),
        cancelButton()
      )
    );
}

/* ---------- staff review ---------- */

const STATUS = {
  pending: { label: "🟡 Pending review", color: 0xf0b232 },
  approved: { label: "🟢 Approved", color: COLORS.success },
  denied: { label: "🔴 Denied", color: COLORS.error },
};

/** Built from the DB document, so it can be re-rendered at any time (no embed to copy). */
function reviewCard(s, { withImage = true } = {}) {
  const st = STATUS[s.status] ?? STATUS.pending;
  const id = String(s._id);
  const created = Math.floor(new Date(s.createdAt ?? Date.now()).getTime() / 1000);

  const meta = [`**Submitted by** <@${s.userId}> (\`${s.userId}\`)`, `**Status** ${st.label}`];
  if (s.reviewedBy) meta.push(`**Reviewed by** <@${s.reviewedBy}>`);

  const card = new ContainerBuilder()
    .setAccentColor(st.color)
    .addTextDisplayComponents(text("## 💡 New Community Suggestion"), text(meta.join("\n")))
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(
      text(`### What is your suggestion?\n${shorten(s.suggestion, LIMITS.answer)}`),
      text(`### How will this improve ${serverName()}?\n${shorten(s.improvement, LIMITS.answer)}`),
      text(`### Photo reference\n${referenceText(s.reference)}`)
    );

  const gallery = withImage ? imageGallery(s.reference) : null;
  if (gallery) card.addMediaGalleryComponents(gallery);

  card.addSeparatorComponents(divider());

  if (s.status === "pending") {
    card.addActionRowComponents(
      new ActionRowBuilder().addComponents(
        button(`suggestion_approve:${id}`, "Approve", ButtonStyle.Success, "✅"),
        button(`suggestion_deny:${id}`, "Deny", ButtonStyle.Danger, "❌")
      )
    );
  }

  return card.addTextDisplayComponents(text(`-# Suggestion ID ${id} · Submitted <t:${created}:R>`));
}

function decisionCard(status) {
  const approved = status === "approved";

  return new ContainerBuilder()
    .setAccentColor(approved ? COLORS.success : COLORS.error)
    .addTextDisplayComponents(
      text(`## ${approved ? "✅" : "❌"} Suggestion ${status}`),
      text(`Your ${serverName()} suggestion has been **${status}** by the Development team. Thank you for submitting it!`)
    );
}

module.exports = {
  serverName,
  NO_REFERENCE,
  LIMITS,
  imageGallery,
  progressCard,
  summaryCard,
  reviewCard,
  decisionCard,
};