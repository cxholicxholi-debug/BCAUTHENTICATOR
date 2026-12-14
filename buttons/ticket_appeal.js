const { respond } = require("../utils/ui");

// Punishment appeals moved to their own system. This only exists for ticket panels that were posted before the
// change and still show the old "Appeal a Punishment" button. Staff can re-send the panel with /send-ticket send.
module.exports = {
  customID: "ticket_appeal",
  execute: async (interaction) =>
    respond(
      interaction,
      "info",
      "Punishment appeals now have their own system. Use the **Appeal Ban** button in the appeals channel. To talk with the Staff team, open a ticket from the updated ticket panel."
    ),
};
