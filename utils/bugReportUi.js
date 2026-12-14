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
const NO_EVIDENCE = "No evidence provided";

const LIMITS = { answer: 700, evidence: 500 };

const shorten = (value, max) => {
  const s = String(value ?? "").trim() || "Not provided";
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

const IMAGE_EXT = /\.(png|jpe?g|gif|webp)(\?.*)?$/i;
const DISCORD_CDN = /^https:\/\/(cdn|media)\.discordapp\.(com|net)\//i;
const isImageUrl = (url) => IMAGE_EXT.test(url) || DISCORD_CDN.test(url);

function evidenceText(ev) {
  if (!ev || ev === NO_EVIDENCE) return "None provided";
  return `[Open evidence](${ev})`;
}

function imageGallery(ev) {
  if (!ev || ev === NO_EVIDENCE || !isImageUrl(ev)) return null;
  return new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(ev));
}

const button = (id, label, style, emoji) => {
  const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
  if (emoji) b.setEmoji(emoji);
  return b;
};

const cancelButton = () => button("bugreport_cancel", "Cancel", ButtonStyle.Danger);


function progressCard({ steps, done, next }) {
  const lines = steps.map((s, i) => {
    const mark = done.includes(i) ? "✅" : i === next ? "👉" : "⬜";
    return `${mark} **${i + 1}. ${s.title}**`;
  });

  const row = new ActionRowBuilder().addComponents(
    ...steps.map((s, i) =>
      button(
        `bugreport_step:${i}`,
        done.includes(i) ? `Edit: ${s.title}` : `${i + 1}. ${s.title}`,
        done.includes(i) ? ButtonStyle.Secondary : ButtonStyle.Primary
      )
    ),
    cancelButton()
  );

  return new ContainerBuilder()
    .setAccentColor(COLORS.brand)
    .addTextDisplayComponents(
      text(`## 🐛 ${serverName()} Bug Report`),
      text("Fill in each section below. You'll get a chance to review everything before it's sent.")
    )
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(text(lines.join("\n")))
    .addSeparatorComponents(divider())
    .addActionRowComponents(row)
    .addTextDisplayComponents(text("-# Your progress is saved for 1 hour"));
}

function summaryCard({ steps, answers }) {
  const a = answers;

  const card = new ContainerBuilder()
    .setAccentColor(COLORS.success)
    .addTextDisplayComponents(
      text("## ✅ Ready to submit"),
      text("Check your report below. Nothing is sent until you press **Submit Bug Report**.")
    )
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(
      text(`### Bug description\n${shorten(a.description, LIMITS.answer)}`),
      text(`### Steps to reproduce\n${shorten(a.steps, LIMITS.answer)}`),
      text(`### Expected vs actual\n${shorten(a.expected, LIMITS.answer)}`),
      text(`### Evidence\n${evidenceText(a.evidence)}`)
    );

  const gallery = imageGallery(a.evidence);
  if (gallery) card.addMediaGalleryComponents(gallery);

  return card
    .addSeparatorComponents(divider())
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        button("bugreport_submit", "Submit Bug Report", ButtonStyle.Success, "📨"),
        cancelButton()
      ),
      new ActionRowBuilder().addComponents(
        ...steps.map((s, i) => button(`bugreport_step:${i}`, `Edit: ${s.title}`, ButtonStyle.Secondary))
      )
    );
}


const STATUS = {
  pending: { label: "🟡 Pending review", color: 0xfee75c },
  approved: { label: "🟢 Approved", color: COLORS.success },
  denied: { label: "🔴 Denied", color: COLORS.error },
};

function reviewCard(r, { withImage = true } = {}) {
  const st = STATUS[r.status] ?? STATUS.pending;
  const id = String(r._id);
  const created = Math.floor(new Date(r.createdAt ?? Date.now()).getTime() / 1000);

  const meta = [`**Submitted by** <@${r.userId}> (\`${r.userId}\`)`, `**Status** ${st.label}`];
  if (r.reviewedBy) meta.push(`**Reviewed by** <@${r.reviewedBy}>`);

  const card = new ContainerBuilder()
    .setAccentColor(st.color)
    .addTextDisplayComponents(text("## 🐛 New Bug Report"), text(meta.join("\n")))
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(
      text(`### Bug description\n${shorten(r.description, LIMITS.answer)}`),
      text(`### Steps to reproduce\n${shorten(r.steps, LIMITS.answer)}`),
      text(`### Expected vs actual\n${shorten(r.expected, LIMITS.answer)}`),
      text(`### Evidence\n${evidenceText(r.evidence)}`)
    );

  const gallery = withImage ? imageGallery(r.evidence) : null;
  if (gallery) card.addMediaGalleryComponents(gallery);

  card.addSeparatorComponents(divider());

  if (r.status === "pending") {
    card.addActionRowComponents(
      new ActionRowBuilder().addComponents(
        button(`bugreport_approve:${id}`, "Approve", ButtonStyle.Success, "✅"),
        button(`bugreport_deny:${id}`, "Deny", ButtonStyle.Danger, "❌")
      )
    );
  }

  return card.addTextDisplayComponents(text(`-# Report ID ${id} · Submitted <t:${created}:R>`));
}

function decisionCard(status, report, reviewerId) {
  const approved = status === "approved";

  return new ContainerBuilder()
    .setAccentColor(approved ? COLORS.success : COLORS.error)
    .addTextDisplayComponents(
      text(`## ${approved ? "✅" : "❌"} Bug report ${status}`),
      text(
        approved
          ? "Your bug report has been approved by the Development team. and is currently being worked on. Thank you for your contribution!"
          : "Your bug report has been reviewed and denied by the Development team, this could be due to a number of reasons. If you feel this was done in error, please reach out to the Development team for clarification."
      )
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(
      text(`**Bug description**\n${shorten(report.description, 400)}`),
      text(`**Reviewed by** <@${reviewerId}>`)
    );
}

module.exports = {
  serverName,
  NO_EVIDENCE,
  LIMITS,
  imageGallery,
  progressCard,
  summaryCard,
  reviewCard,
  decisionCard,
};