const mongoose = require("mongoose");

const schema = new mongoose.Schema(
  {
    guildId: { type: String, required: true },
    userId: { type: String, required: true },
    // "draft" lives in the DB now, so progress survives restarts and nothing sits in a Map
    status: {
      type: String,
      enum: ["draft", "pending", "approved", "denied"],
      default: "draft",
    },
    answers: { type: mongoose.Schema.Types.Mixed, default: {} },
    expiresAt: Date, 
    submittedAt: Date,
    reviewNote: { type: String, default: null },
    reviewChannelId: String,
    reviewMessageId: String,
    reviewedBy: String,
    reviewedAt: Date,
  },
  { timestamps: true, minimize: false }
);

schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
schema.index({ guildId: 1, userId: 1 }, { unique: true, partialFilterExpression: { status: "draft" } });
schema.index({ guildId: 1, userId: 1, status: 1 });

module.exports = mongoose.model("StaffApplication", schema);