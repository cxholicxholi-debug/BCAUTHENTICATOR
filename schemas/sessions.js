const mongoose = require("mongoose");

const schema = new mongoose.Schema(
  {
    guildId: { type: String, required: true },
    code: { type: String, required: true }, // short ID people can type, e.g. "a3f9c1"
    title: { type: String, required: true },
    description: { type: String, default: "" },
    hostId: { type: String, required: true },
    channelId: { type: String, required: true },
    messageId: { type: String, default: null },
    startsAt: { type: Date, required: true },
    status: { type: String, enum: ["scheduled", "started", "cancelled"], default: "scheduled" },
    going: { type: [String], default: [] },
    maybe: { type: [String], default: [] },
    no: { type: [String], default: [] },
    reminded: { type: Boolean, default: false },
  },
  { timestamps: true }
);

schema.index({ guildId: 1, code: 1 }, { unique: true });
schema.index({ status: 1, startsAt: 1 });

module.exports = mongoose.model("Session", schema);
