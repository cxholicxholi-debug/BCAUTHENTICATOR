const mongoose = require("mongoose");

const schema = new mongoose.Schema(
  {
    guildId: { type: String, required: true },
    userId: { type: String, required: true },
    status: { type: String, enum: ["draft", "pending", "approved", "denied"], default: "draft" },
    answers: { type: mongoose.Schema.Types.Mixed, default: {} },
    robloxId: String,
    robloxName: String,
    expiresAt: Date,
    submittedAt: Date,
    reviewChannelId: String,
    reviewMessageId: String,
    reviewedBy: String,
    reviewedAt: Date,
    reviewNote: { type: String, default: null },
  },
  { timestamps: true, minimize: false }
);

schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
schema.index({ guildId: 1, userId: 1 }, { unique: true, partialFilterExpression: { status: "draft" } });
schema.index({ guildId: 1, userId: 1, status: 1 }, { unique: true, partialFilterExpression: { status: "pending" } });

module.exports = mongoose.model("BanAppeal", schema);