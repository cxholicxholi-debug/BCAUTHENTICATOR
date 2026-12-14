const Ticket = require("../schemas/Ticket");

/**
 * A closed ticket's channel is deleted 10 seconds later by a timer, which is lost if the bot restarts in
 * between. On startup, delete any channel of a ticket that was closed in the last 24 hours and still exists.
 */
async function sweepClosedTickets(client) {
  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const closed = await Ticket.find({ status: "closed", closedAt: { $gt: since } });

    let removed = 0;
    for (const ticket of closed) {
      const channel = await client.channels.fetch(ticket.channelID).catch(() => null);
      if (!channel) continue;
      await channel.delete("Ticket was closed (cleanup after restart)").then(() => removed++, () => {});
    }

    if (removed) console.info(`[TICKETS] Removed ${removed} leftover closed ticket channel(s).`);
  } catch (error) {
    console.error("[TICKETS] Cleanup failed:", error.message);
  }
}

module.exports = { sweepClosedTickets };
