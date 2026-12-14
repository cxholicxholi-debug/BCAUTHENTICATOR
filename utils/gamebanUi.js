// discord.js v14.19+ (Components V2)
const {
  ContainerBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  SeparatorSpacingSize,
} = require("discord.js");

const { COLORS, text, divider } = require("./ui");
const { section } = require("./settings");

// V2 messages allow ~4000 characters of text in total
const FIELD_MAX = 700;

const shorten = (value, max = FIELD_MAX) => {
  const s = String(value ?? "").trim() || "Not provided";
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

const isUrl = (v) => /^https?:\/\//i.test(String(v ?? ""));
const linkOrText = (v) => (isUrl(v) ? `[Open proof](${v})` : shorten(v, 300));

const parseYesNo = (v) => (typeof v === "boolean" ? v : /^(y|yes|true)$/i.test(String(v ?? "").trim()));
const formatDuration = (days) => (Number(days) === 0 ? "Permanent" : `${days} day(s)`);

const button = (id, label, style, emoji) => {
  const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
  if (emoji) b.setEmoji(emoji);
  return b;
};

const stepDone = (step, answers) => step.questions.every((q) => answers?.[q.id]);

/** Shown while a section is still missing. */
function progressCard({ steps, answers, next }) {
  const lines = steps.map((s, i) => {
    const mark = stepDone(s, answers) ? "✅" : i === next ? "👉" : "⬜";
    return `${mark} **${i + 1}. ${s.title}** · ${s.summary}`;
  });

  const row = new ActionRowBuilder().addComponents(
    ...steps.map((s, i) =>
      button(
        `gameban_step:${i}`,
        stepDone(s, answers) ? `Edit: ${s.title}` : `${i + 1}. ${s.title}`,
        stepDone(s, answers) ? ButtonStyle.Secondary : ButtonStyle.Primary
      )
    ),
    button("gameban_cancel", "Cancel", ButtonStyle.Danger)
  );

  return new ContainerBuilder()
    .setAccentColor(COLORS.brand)
    .addTextDisplayComponents(
      text("## 🔨 Game Ban Request"),
      text("Fill in each section. You'll review everything before the ban is applied.")
    )
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(text(lines.join("\n")))
    .addSeparatorComponents(divider())
    .addActionRowComponents(row)
    .addTextDisplayComponents(text("-# Your progress is saved for 1 hour"));
}

/** Shown once everything is filled in. */
function reviewCard({ steps, answers: a }) {
  const approval = Boolean(section("gameBan").approvalChannelId);

  return new ContainerBuilder()
    .setAccentColor(COLORS.warn)
    .addTextDisplayComponents(
      text("## 📋 Review Game Ban"),
      text(
        approval
          ? "Check everything below. **This is sent to the approvers, and nothing is applied until one of them approves it.**"
          : "Check everything below. **Nothing is applied until you press Submit Ban.**"
      )
    )
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(
      text(
        [
          `**Roblox username** ${shorten(a.username, 60)}`,
          `**Duration** ${formatDuration(a.duration)}`,
          `**Exclude alts** ${parseYesNo(a.exalts) ? "Yes" : "No"}`,
        ].join("\n")
      )
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(
      text(`### Proof\n${linkOrText(a.proof)}`),
      text(`### Public reason\n${shorten(a.pubreason)}`),
      text(`### Private reason\n${shorten(a.privreason)}`)
    )
    .addSeparatorComponents(divider())
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        approval
          ? button("gameban_submit", "Submit for approval", ButtonStyle.Success, "📨")
          : button("gameban_submit", "Submit Ban", ButtonStyle.Danger, "🔨"),
        ...steps.map((s, i) => button(`gameban_step:${i}`, `Edit: ${s.title}`, ButtonStyle.Secondary, "✏️")),
        button("gameban_cancel", "Cancel", ButtonStyle.Secondary)
      )
    );
}

/* ---------- staff log ---------- */

function logCard({ robloxUser, durationDays, pubreason, privreason, proof, excludeAlts, submittedBy, approvedBy, statusCode }) {
  return new ContainerBuilder()
    .setAccentColor(COLORS.success)
    .addTextDisplayComponents(
      text("## ✅ Game Ban Submitted"),
      text(
        [
          `**Roblox** [${robloxUser.name}](https://www.roblox.com/users/${robloxUser.id}/profile) (\`${robloxUser.id}\`)`,
          `**Duration** ${formatDuration(durationDays)}`,
          `**Alts excluded** ${excludeAlts ? "Yes" : "No"}`,
          `**Submitted by** <@${submittedBy}> (\`${submittedBy}\`)`,
          ...(approvedBy ? [`**Approved by** <@${approvedBy}> (\`${approvedBy}\`)`] : []),
          `**API status** ${statusCode}`,
        ].join("\n")
      )
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(
      text(`### Public reason\n${shorten(pubreason)}`),
      text(`### Private reason\n${shorten(privreason)}`),
      text(`### Proof\n${linkOrText(proof)}`)
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text(`-# <t:${Math.floor(Date.now() / 1000)}:F>`));
}

/* ---------- approval ---------- */

const REQUEST_STATUS = {
  pending: { label: "🟡 Awaiting approval", color: 0xf0b232 },
  applied: { label: "🟢 Approved · ban applied", color: COLORS.success },
  denied: { label: "🔴 Denied", color: COLORS.error },
};

const stamp = (date, style = "F") => `<t:${Math.floor(new Date(date).getTime() / 1000)}:${style}>`;

/** The card approvers see. Built from the database document, so it re-renders correctly at any status. */
function approvalCard(r) {
  const st = REQUEST_STATUS[r.status] ?? REQUEST_STATUS.pending;
  const a = r.answers ?? {};
  const id = String(r._id);

  const meta = [
    `**Target** [${r.robloxName}](https://www.roblox.com/users/${r.robloxId}/profile) (\`${r.robloxId}\`)`,
    `**Duration** ${formatDuration(a.duration)}`,
    `**Alts excluded** ${parseYesNo(a.exalts) ? "Yes" : "No"}`,
    `**Requested by** <@${r.userId}> (\`${r.userId}\`)`,
    `**Status** ${st.label}`,
  ];
  if (r.reviewedBy) meta.push(`**${r.status === "denied" ? "Denied" : "Approved"} by** <@${r.reviewedBy}> · ${stamp(r.reviewedAt, "R")}`);

  const card = new ContainerBuilder()
    .setAccentColor(st.color)
    .addTextDisplayComponents(text("## 🔨 Game Ban Request"), text(meta.join("\n")))
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(
      text(`### Proof\n${linkOrText(a.proof)}`),
      text(`### Public reason\n${shorten(a.pubreason)}`),
      text(`### Private reason\n${shorten(a.privreason)}`)
    );

  if (r.reviewNote) card.addTextDisplayComponents(text(`### Note from the reviewer\n${shorten(r.reviewNote, 500)}`));

  card.addSeparatorComponents(divider());

  if (r.status === "pending") {
    card.addActionRowComponents(
      new ActionRowBuilder().addComponents(
        button(`gameban_approve:${id}`, "Approve", ButtonStyle.Success, "✅"),
        button(`gameban_deny:${id}`, "Deny", ButtonStyle.Danger, "❌")
      )
    );
  }

  return card.addTextDisplayComponents(text(`-# Request ${id} · submitted ${stamp(r.submittedAt ?? r.createdAt ?? Date.now(), "R")}`));
}

/** DM telling the staff member what happened to their request. */
function requesterCard(r, guildName) {
  const approved = r.status === "applied";

  const card = new ContainerBuilder()
    .setAccentColor(approved ? COLORS.success : COLORS.error)
    .addTextDisplayComponents(
      text(`## ${approved ? "✅ Ban approved" : "❌ Ban request denied"}`),
      text(
        approved
          ? `Your ban request for **${r.robloxName}** in **${guildName}** was approved by <@${r.reviewedBy}> and has been applied.`
          : `Your ban request for **${r.robloxName}** in **${guildName}** was denied by <@${r.reviewedBy}>. No ban was applied.`
      )
    );

  if (r.reviewNote) card.addSeparatorComponents(divider()).addTextDisplayComponents(text(`### Reason\n${shorten(r.reviewNote, 500)}`));
  return card;
}

module.exports = { progressCard, reviewCard, logCard, approvalCard, requesterCard, parseYesNo, formatDuration };
