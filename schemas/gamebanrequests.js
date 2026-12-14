const mongoose = require("mongoose");

const schema = new mongoose.Schema(
  {
    guildId: { type: String, required: true },
    userId: { type: String, required: true },
    // draft = being filled in, pending = waiting for an approver, denied = an approver said no, applied = ban went through
    status: { type: String, enum: ["draft", "pending", "denied", "applied"], default: "draft" },
    answers: { type: mongoose.Schema.Types.Mixed, default: {} },
    expiresAt: Date,
    submittingAt: Date, // DB-side lock so a double click can never ban twice
    appliedAt: Date,
    submittedAt: Date,
    reviewChannelId: String, // the approval message
    reviewMessageId: String,
    reviewedBy: String,
    reviewedAt: Date,
    reviewNote: { type: String, default: null },
    apiStatus: Number, // what Roblox answered when the ban was applied
    robloxId: String,
    robloxName: String,
  },
  { timestamps: true, minimize: false }
);

schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
schema.index({ guildId: 1, userId: 1 }, { unique: true, partialFilterExpression: { status: "draft" } });
schema.index({ guildId: 1, robloxId: 1 });
schema.index({ guildId: 1, status: 1 });

module.exports = mongoose.model("GameBanRequest", schema);