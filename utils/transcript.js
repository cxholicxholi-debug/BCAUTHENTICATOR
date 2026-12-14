const { AttachmentBuilder } = require("discord.js");

const MAX_MESSAGES = 1000;

/** Reads a channel's history (oldest first) and returns { file, count } where file is a .txt attachment. */
async function buildTranscript(channel, { name = channel.name } = {}) {
  const messages = [];
  let before;

  while (messages.length < MAX_MESSAGES) {
    const batch = await channel.messages.fetch({ limit: 100, before }).catch(() => null);
    if (!batch?.size) break;
    messages.push(...batch.values());
    before = batch.last().id;
  }

  messages.sort((a, b) => a.createdTimestamp - b.createdTimestamp);

  const lines = [];
  for (const m of messages) {
    const parts = [];
    if (m.content) parts.push(m.content);
    for (const a of m.attachments.values()) parts.push(`[attachment] ${a.name}: ${a.url}`);

    // The bot's own ticket cards are Components V2 (no content), so they're skipped instead of printing empty lines
    if (!parts.length) continue;

    const when = new Date(m.createdTimestamp).toISOString().replace("T", " ").slice(0, 19);
    lines.push(`[${when} UTC] ${m.author.tag} (${m.author.id}): ${parts.join("\n    ")}`);
  }

  const header = [
    `Transcript of #${name}`,
    `Generated ${new Date().toISOString()}`,
    `Messages: ${lines.length}${messages.length >= MAX_MESSAGES ? ` (limited to the last ${MAX_MESSAGES})` : ""}`,
    "-".repeat(60),
    "",
  ].join("\n");

  const file = new AttachmentBuilder(Buffer.from(header + (lines.join("\n") || "(no messages)"), "utf8"), {
    name: `transcript-${name}.txt`.replace(/[^a-zA-Z0-9._-]/g, "_"),
  });

  return { file, count: lines.length };
}

module.exports = { buildTranscript };
