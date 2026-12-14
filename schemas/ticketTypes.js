const mongoose = require("mongoose");

// Ticket options created with /ticket-option. The three built-in ones (Development Team, General Support,
// Internal Affairs) live in utils/ticketConfig.js and are configured in /settings.
const schema = new mongoose.Schema(
  {
    guildId: { type: String, required: true },
    key: { type: String, required: true }, // slug of the name, e.g. "partnership"
    label: { type: String, required: true },
    description: { type: String, required: true },
    emoji: { type: String, default: "🎫" },
    color: { type: Number, default: 0x5865f2 }, // accent colour of the ticket card
    style: { type: String, enum: ["primary", "secondary", "success", "danger"], default: "primary" },
    roleId: { type: String, required: true }, // pinged and given access
    categoryId: { type: String, default: null },
    requireVerified: { type: Boolean, default: true },
    // Deleted options are hidden and can't be opened, but stay on file so tickets that are already open keep working
    deleted: { type: Boolean, default: false },
    createdBy: { type: String, default: null },
  },
  { timestamps: true }
);

schema.index({ guildId: 1, key: 1 }, { unique: true });

module.exports = mongoose.model("TicketType", schema);
