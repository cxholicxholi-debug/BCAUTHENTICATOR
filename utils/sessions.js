// discord.js v14.19+ (Components V2)
const {
  ContainerBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
} = require("discord.js");

const { section } = require("./settings");
const { COLORS, text, divider } = require("./ui");

const UNITS = { d: 86_400_000, h: 3_600_000, m: 60_000 };
const MAX_AHEAD_MS = 60 * 86_400_000;

const FORMATS =
  "Use `in 2h 30m`, `2026-10-25 18:00` (UTC, or add an offset like `+02:00`), or a Discord timestamp like `<t:1730000000>`.";

/** Turns what a host typed into a start time in ms. Returns { ms } or { error }. */
function parseWhen(input, now = Date.now()) {
  const raw = String(input ?? "").trim();
  let ms;
  let m;

  if ((m = raw.match(/^<t:(\d{9,13})(?::[a-zA-Z])?>$/) ?? raw.match(/^(\d{10}|\d{13})$/))) {
    // Discord timestamp or unix time (seconds, or milliseconds when 13 digits)
    ms = m[1].length === 13 ? Number(m[1]) : Number(m[1]) * 1000;
  } else if ((m = raw.toLowerCase().match(/^(?:in\s+)?((?:\d+\s*(?:days?|d|hours?|hrs?|h|minutes?|mins?|m)\s*)+)$/))) {
    let total = 0;
    for (const t of m[1].matchAll(/(\d+)\s*(days?|d|hours?|hrs?|h|minutes?|mins?|m)/g)) total += Number(t[1]) * UNITS[t[2][0]];
    ms = now + total;
  } else if ((m = raw.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})\s*(?:(?:UTC|Z)|([+-])(\d{2}):?(\d{2}))?$/i))) {
    const [, y, mo, d, h, mi, sign, oh, om] = m.map((v, i) => (i >= 1 && i <= 5 ? Number(v) : v));
    const base = new Date(Date.UTC(y, mo - 1, d, h, mi));

    // Rejects things like Feb 31st or 25:00 instead of silently rolling over
    if (base.getUTCMonth() !== mo - 1 || base.getUTCDate() !== d || h > 23 || mi > 59) {
      return { error: `That date doesn't exist. ${FORMATS}` };
    }
    ms = base.getTime();
    if (sign) ms -= (sign === "+" ? 1 : -1) * (Number(oh) * 60 + Number(om)) * 60_000;
  } else {
    return { error: `I couldn't read that time. ${FORMATS}` };
  }

  if (ms < now + 60_000) return { error: "That time is in the past (or less than a minute away)." };
  if (ms > now + MAX_AHEAD_MS) return { error: "Sessions can be scheduled up to 60 days ahead." };
  return { ms };
}

/** Hosts = the host roles from /settings, or anyone with Manage Server until those are set. */
function canHost(member) {
  if (member?.permissions?.has(PermissionFlagsBits.Administrator)) return true;
  const roles = section("sessions").hostRoleIds ?? [];
  if (roles.length) return roles.some((id) => member?.roles?.cache?.has(id));
  return Boolean(member?.permissions?.has(PermissionFlagsBits.ManageGuild));
}

const mentions = (ids, max = 10) => {
  if (!ids.length) return "—";
  const shown = ids.slice(0, max).map((id) => `<@${id}>`).join(" ");
  return ids.length > max ? `${shown} +${ids.length - max} more` : shown;
};

const unix = (date) => Math.floor(new Date(date).getTime() / 1000);

function sessionCard(s) {
  const status = { scheduled: null, started: "🟢 Started", cancelled: "⚫ Cancelled" }[s.status];

  const card = new ContainerBuilder()
    .setAccentColor({ scheduled: COLORS.brand, started: COLORS.success, cancelled: COLORS.muted }[s.status])
    .addTextDisplayComponents(
      text(`## 📅 ${s.title}`),
      ...(s.description ? [text(s.description)] : []),
      text(`**Starts** <t:${unix(s.startsAt)}:F> (<t:${unix(s.startsAt)}:R>)\n**Host** <@${s.hostId}>${status ? `\n**Status** ${status}` : ""}`)
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(
      text(`✅ **Going (${s.going.length})**\n${mentions(s.going)}`),
      text(`❔ **Maybe (${s.maybe.length})**\n${mentions(s.maybe)}`),
      text(`❌ **Can't make it (${s.no.length})**\n${mentions(s.no)}`)
    );

  if (s.status === "scheduled") {
    const id = String(s._id);
    card.addSeparatorComponents(divider()).addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`session_rsvp:${id}:going`).setLabel("Going").setEmoji("✅").setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`session_rsvp:${id}:maybe`).setLabel("Maybe").setEmoji("❔").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`session_rsvp:${id}:no`).setLabel("Can't make it").setEmoji("❌").setStyle(ButtonStyle.Danger)
      )
    );
  }

  return card.addTextDisplayComponents(text(`-# Session ID \`${s.code}\``));
}

module.exports = { parseWhen, canHost, sessionCard, FORMATS };
