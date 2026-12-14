const mongoose = require("mongoose");

const ticketSchema = new mongoose.Schema(
  {
    guildId: { type: String, default: null, index: true }, // null on tickets from before multi-server support
    ticketID: { type: String, required: true },
    userID: { type: String, required: true },
    type: { type: String, required: true }, // dev | general | ia (appeal = legacy, tickets opened before the change)
    channelID: { type: String, required: true },
    messageID: { type: String, default: null },
    claimedBy: { type: String, default: null },
    status: { type: String, enum: ["open", "closed"], default: "open" },
    closedBy: { type: String, default: null },
    closedAt: { type: Date, default: null },
  },
  // Indexes are built by utils/migrations.js (one at a time), not automatically
  { timestamps: true, autoIndex: false }
);

// One ticket per channel. Old records with no channel are ignored by the rule instead of counting as duplicates.
ticketSchema.index({ channelID: 1 }, { unique: true, partialFilterExpression: { channelID: { $type: "string" } } });

// One open ticket per user and type, per server. Incomplete old records (no user or type saved) are ignored.
ticketSchema.index(
  { guildId: 1, userID: 1, type: 1 },
  { unique: true, partialFilterExpression: { status: "open", userID: { $type: "string" }, type: { $type: "string" } } }
);

module.exports = mongoose.model("Ticket", ticketSchema);