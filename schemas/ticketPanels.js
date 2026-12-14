const mongoose = require("mongoose");

// Every ticket panel message the bot has posted, so they can be updated when ticket options change
const schema = new mongoose.Schema(
  {
    guildId: { type: String, required: true },
    channelId: { type: String, required: true },
    messageId: { type: String, required: true },
  },
  { timestamps: true }
);

schema.index({ guildId: 1, messageId: 1 }, { unique: true });

module.exports = mongoose.model("TicketPanel", schema);
