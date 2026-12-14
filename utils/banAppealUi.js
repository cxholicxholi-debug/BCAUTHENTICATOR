// utils/banAppealUi.js
// discord.js v14.19+ (Components V2)
const {
  ContainerBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  SeparatorSpacingSize,
} = require("discord.js");

const { COLORS, text, divider } = require("./ui");
const { getBanState } = require("./robloxRestrictions");

const shorten = (value, max = 900) => {
  const s = String(value ?? "").trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s || "Not provided";
};

const STATUS = {
  pending: { label: "🟡 Pending review", color: 0xf0b232 },
  approved: { label: "🟢 Approved (unbanned)", color: COLORS.success },
  denied: { label: "🔴 Denied", color: COLORS.error },
};

const ts = (date, style = "F") => `<t:${Math.floor(new Date(date).getTime() / 1000)}:${style}>`;
const profile = (a) => `[${a.robloxName}](https://www.roblox.com/users/${a.robloxId}/profile) (\`${a.robloxId}\`)`;

const btn = (id, label, style, emoji) =>
  new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setEmoji(emoji);

/* ---------- public panel ---------- */

function panelCard({ cooldownDays = 7 } = {}) {
  return new ContainerBuilder()
    .setAccentColor(COLORS.brand)
    .addTextDisplayComponents(
      text("## 📨 Game Ban Appeal"),
      text("Banned from the game and think it was a mistake? Submit an appeal and our staff will review it.")
    )
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(
      text(
        [
          "**Before you appeal**",
          "- Have your exact Roblox username ready",
          "- Be honest. Appeals with false information are denied",
          `- One appeal at a time. If it's denied you can appeal again after ${cooldownDays} days`,
        ].join("\n")
      )
    )
    .addSeparatorComponents(divider())
    .addActionRowComponents(new ActionRowBuilder().addComponents(btn("ban_appeal_start", "Appeal Ban", ButtonStyle.Primary, "📨")))
    .addTextDisplayComponents(text("-# You'll get a DM with the result. Make sure your DMs are open."));
}

/* ---------- staff review ---------- */

/** Built from the DB document, so it re-renders correctly at any status. */
function reviewCard(a) {
  const st = STATUS[a.status] ?? STATUS.pending;
  const ans = a.answers ?? {};
  const id = String(a._id);

  const meta = [
    `**Appellant** <@${a.userId}> (\`${a.userId}\`)`,
    `**Roblox account** ${profile(a)}`,
    `**Status** ${st.label}`,
  ];
  if (a.reviewedBy) meta.push(`**Reviewed by** <@${a.reviewedBy}> · ${ts(a.reviewedAt, "R")}`);

  const card = new ContainerBuilder()
    .setAccentColor(st.color)
    .addTextDisplayComponents(text("## 📨 Game Ban Appeal"), text(meta.join("\n")))
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(
      text(`### Why they think they were banned\n${shorten(ans.ban_reason, 500)}`),
      text(`### Why we should unban them\n${shorten(ans.appeal, 1000)}`)
    );

  if (ans.extra) card.addTextDisplayComponents(text(`### Additional information\n${shorten(ans.extra, 500)}`));
  if (a.reviewNote) card.addTextDisplayComponents(text(`### Staff note\n${shorten(a.reviewNote, 500)}`));

  card.addSeparatorComponents(divider());

  if (a.status === "pending") {
    card.addActionRowComponents(
      new ActionRowBuilder().addComponents(
        btn(`ban_appeal_check:${id}`, "Check Ban", ButtonStyle.Secondary, "🔍"),
        btn(`ban_appeal_unban:${id}`, "Unban", ButtonStyle.Success, "🔓"),
        btn(`ban_appeal_deny:${id}`, "Deny Appeal", ButtonStyle.Danger, "❌")
      )
    );
  }

  return card.addTextDisplayComponents(text(`-# Appeal ID ${id} · Submitted ${ts(a.submittedAt ?? a.createdAt ?? Date.now(), "R")}`));
}

/** Ephemeral card shown by the Check Ban button. */
function banStatusCard({ appeal, restriction }) {
  const { state, startsAt, expiresAt } = getBanState(restriction);

  const status = {
    banned: "🔴 Currently banned",
    expired: "⚪ Ban has expired",
    none: "🟢 Not banned",
  }[state];

  const card = new ContainerBuilder()
    .setAccentColor(state === "banned" ? COLORS.error : COLORS.success)
    .addTextDisplayComponents(text("## 🔍 Ban Status"), text(`**Roblox account** ${profile(appeal)}\n**Status** ${status}`));

  if (state === "none") {
    return card.addTextDisplayComponents(text("No active game ban was found for this account. They may already have been unbanned."));
  }

  const lines = [
    `**Started** ${startsAt ? ts(startsAt) : "Unknown"}`,
    `**Expires** ${expiresAt ? ts(expiresAt) : "Never (permanent)"}`,
    `**Alts excluded** ${restriction.excludeAltAccounts ? "Yes" : "No"}`,
  ];
  if (restriction.inherited) lines.push("**Inherited** Yes (applied because of a linked account)");

  return card
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(
      text(lines.join("\n")),
      text(`### Public reason\n${shorten(restriction.displayReason, 400)}`),
      text(`### Private reason\n${shorten(restriction.privateReason, 400)}`)
    );
}

/* ---------- DM to the player ---------- */

function resultCard(a, guildName) {
  const approved = a.status === "approved";

  const card = new ContainerBuilder()
    .setAccentColor(approved ? COLORS.success : COLORS.error)
    .addTextDisplayComponents(
      text(`## ${approved ? "✅ Appeal Approved" : "❌ Appeal Denied"}`),
      text(
        approved
          ? `Your ban appeal in **${guildName}** was **approved**. **${a.robloxName}** has been unbanned and you can rejoin the game.`
          : `Your ban appeal in **${guildName}** was **denied**. Your ban for **${a.robloxName}** stays in place.`
      )
    );

  if (!approved && a.reviewNote) card.addTextDisplayComponents(text(`### Reason\n${shorten(a.reviewNote, 500)}`));
  return card;
}

module.exports = { panelCard, reviewCard, banStatusCard, resultCard };