const Session = require("../schemas/sessions");
const { section } = require("./settings");
const { runWithGuild } = require("./context");
const { sessionCard } = require("./sessions");
const { notice, V2 } = require("./ui");

const TICK_MS = 60_000;
let timer = null;

async function post(client, session, content) {
  const channel = await client.channels.fetch(session.channelId).catch(() => null);
  if (channel?.guildId && channel.guildId !== session.guildId) return null;
  if (!channel?.isSendable()) return null;

  const people = [...new Set([...session.going, ...session.maybe])];
  const mentions = people.length ? ` ${people.map((id) => `<@${id}>`).join(" ")}` : "";

  await channel
    .send({ components: [notice("info", `${content}${mentions}`)], flags: V2, allowedMentions: { users: people.slice(0, 100) } })
    .catch((error) => console.error("[SESSIONS] Failed to post:", error.message));
  return channel;
}

/** One pass: send due reminders, then start sessions whose time has come. Exported so it can be tested. */
async function tick(client, now = Date.now()) {
  // Reminder time is a per-server setting, so look far enough ahead (2h max) and check each session against its own server
  const reminderFor = (guildId) => (section("sessions", guildId).reminderMinutes ?? 15) * 60_000;

  const candidates = await Session.find({ status: "scheduled", reminded: false, startsAt: { $lte: new Date(now + 120 * 60_000) } });
  const reminders = candidates.filter((s) => s.startsAt.getTime() <= now + reminderFor(s.guildId));
  for (const s of reminders) {
    // Claimed atomically, so even two bot instances never send the same reminder twice
    const claimed = await Session.findOneAndUpdate({ _id: s._id, reminded: false, status: "scheduled" }, { reminded: true }, { new: true });
    if (!claimed) continue;
    await runWithGuild(claimed.guildId, () => post(client, claimed, `⏰ **${claimed.title}** starts <t:${Math.floor(claimed.startsAt.getTime() / 1000)}:R>.`));
  }

  const starting = await Session.find({ status: "scheduled", startsAt: { $lte: new Date(now) } });
  for (const s of starting) {
    const started = await Session.findOneAndUpdate({ _id: s._id, status: "scheduled" }, { status: "started", reminded: true }, { new: true });
    if (!started) continue;

    const channel = await runWithGuild(started.guildId, () => post(client, started, `🟢 **${started.title}** is starting now!`));

    // The RSVP buttons go away once it has started
    const message = started.messageId ? await channel?.messages?.fetch(started.messageId).catch(() => null) : null;
    await runWithGuild(started.guildId, () => message?.edit({ components: [sessionCard(started)], flags: V2, allowedMentions: { parse: [] } })).catch(() => {});
  }
}

function startSessionScheduler(client) {
  if (timer) return;
  const run = () => tick(client).catch((error) => console.error("[SESSIONS] Scheduler error:", error.message));
  setTimeout(run, 10_000); // first pass shortly after startup, catches anything due while the bot was offline
  timer = setInterval(run, TICK_MS);
}

module.exports = { startSessionScheduler, tick };
