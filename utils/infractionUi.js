// discord.js v14.19+ (Components V2)
const { ContainerBuilder } = require("discord.js");

const Infraction = require("../schemas/infractions");
const { section } = require("./settings");
const { COLORS, text, divider, V2 } = require("./ui");

const TYPES = {
  warning: { label: "Warning", emoji: "⚠️", color: COLORS.warn },
  strike: { label: "Strike", emoji: "⚡", color: COLORS.error },
  suspension: { label: "Suspension", emoji: "⏸️", color: COLORS.error },
  demotion: { label: "Demotion", emoji: "⬇️", color: COLORS.error },
  note: { label: "Note", emoji: "📝", color: COLORS.brand },
};

const stamp = (date, style = "f") => `<t:${Math.floor(new Date(date).getTime() / 1000)}:${style}>`;
const short = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s));

/** Everyone listed as a manager, or anyone with Manage Server when no roles are set yet. */
function canManage(member) {
  if (member?.permissions?.has("Administrator")) return true;
  const roles = section("infractions").managerRoleIds ?? [];
  if (roles.length) return roles.some((id) => member?.roles?.cache?.has(id));
  return Boolean(member?.permissions?.has("ManageGuild"));
}

const strikeLimit = () => section("infractions").strikeThreshold ?? 3;
const activeStrikes = (guildId, userId) => Infraction.countDocuments({ guildId, userId, type: "strike", active: true });

/** Detailed card for a single case. */
function caseCard(doc, { removedNote = true } = {}) {
  const t = TYPES[doc.type];
  const lines = [
    `**Staff member** <@${doc.userId}> (\`${doc.userId}\`)`,
    `**Issued by** <@${doc.issuedBy}>`,
    `**Date** ${stamp(doc.createdAt)}`,
    `**Status** ${doc.active ? "🟢 Active" : "⚫ Removed"}`,
  ];
  if (doc.proof) lines.push(`**Proof** ${/^https?:\/\//i.test(doc.proof) ? `[Open](${doc.proof})` : short(doc.proof, 200)}`);

  const card = new ContainerBuilder()
    .setAccentColor(doc.active ? t.color : COLORS.muted)
    .addTextDisplayComponents(text(`## ${t.emoji} ${t.label} · Case #${doc.caseId}`), text(lines.join("\n")))
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text(`### Reason\n${short(doc.reason, 900)}`));

  if (removedNote && !doc.active) {
    card.addTextDisplayComponents(text(`-# Removed by <@${doc.removedBy}> ${doc.removedAt ? stamp(doc.removedAt, "R") : ""}${doc.removeReason ? `: ${short(doc.removeReason, 200)}` : ""}`));
  }
  return card;
}

/** A staff member's record: totals first, then the newest cases. */
async function recordCard(guildId, user, { limit = 10 } = {}) {
  const [all, strikes] = await Promise.all([
    Infraction.find({ guildId, userId: user.id }).sort({ caseId: -1 }).lean(),
    activeStrikes(guildId, user.id),
  ]);

  const active = all.filter((d) => d.active);
  const counts = Object.entries(TYPES)
    .map(([key, t]) => [t, active.filter((d) => d.type === key).length])
    .filter(([, n]) => n > 0)
    .map(([t, n]) => `${t.emoji} ${n} ${t.label.toLowerCase()}${n === 1 ? "" : "s"}`);

  const card = new ContainerBuilder()
    .setAccentColor(strikes >= strikeLimit() ? COLORS.error : COLORS.brand)
    .addTextDisplayComponents(
      text(`## 📕 Record for ${user.username ?? user.tag ?? user.id}`),
      text(
        all.length
          ? [`**Active** ${counts.join(" · ") || "none"}`, `**Strikes** ${strikes}/${strikeLimit()}`, `**Total on record** ${all.length}`].join("\n")
          : "Clean record. No infractions."
      )
    );

  if (all.length) {
    card.addSeparatorComponents(divider()).addTextDisplayComponents(
      text(
        all
          .slice(0, limit)
          .map((d) => `${TYPES[d.type].emoji} **#${d.caseId}** ${TYPES[d.type].label}${d.active ? "" : " *(removed)*"} · ${stamp(d.createdAt, "d")} · ${short(d.reason, 90)}`)
          .join("\n")
      )
    );
    if (all.length > limit) card.addTextDisplayComponents(text(`-# …and ${all.length - limit} older case(s). Use \`/infraction view\` for details.`));
  }
  return card;
}

/** DM sent to the staff member. */
function dmCard(doc, guildName) {
  const t = TYPES[doc.type];
  return new ContainerBuilder()
    .setAccentColor(t.color)
    .addTextDisplayComponents(
      text(`## ${t.emoji} You received a ${t.label.toLowerCase()}`),
      text(`**Server** ${guildName}\n**Case** #${doc.caseId}\n**Issued by** <@${doc.issuedBy}>`)
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text(`### Reason\n${short(doc.reason, 900)}`));
}

/** Posts to the infractions log (or the moderation log as a fallback). Optionally pings the alert role. */
async function sendLog(client, card, { pingRole = false } = {}) {
  const id = section("infractions").logChannelId || section("moderation").logChannelId;
  if (!id) return false;

  const channel = await client.channels.fetch(id).catch(() => null);
  if (!channel?.isSendable()) return false;

  const roleId = pingRole ? section("infractions").alertRoleId : null;
  const components = roleId ? [text(`<@&${roleId}>`), card] : [card];

  return channel
    .send({ components, flags: V2, allowedMentions: roleId ? { roles: [roleId] } : { parse: [] } })
    .then(() => true, (error) => {
      console.error("[INFRACTIONS] Log failed:", error.message);
      return false;
    });
}

module.exports = { TYPES, canManage, strikeLimit, activeStrikes, caseCard, recordCard, dmCard, sendLog };
