const mongoose = require("mongoose");

const NO_EVIDENCE = "No evidence provided";

const bugReportSchema = new mongoose.Schema(
  {
    guildId: { type: String, required: true },
    userId: { type: String, required: true },

    // Empty while the report is still a draft; checked again when it's submitted
    description: { type: String, default: "" },
    steps: { type: String, default: "" },
    expected: { type: String, default: "" },
    evidence: { type: String, default: NO_EVIDENCE },

    status: {
      type: String,
      enum: ["draft", "pending", "approved", "denied"],
      default: "pending",
    },

    // Draft progress: indexes of the form sections that passed validation
    stepsDone: { type: [Number], default: [] },
    // Only set on drafts. Mongo deletes the draft once this date passes.
    expiresAt: { type: Date, default: undefined },

    reviewedBy: { type: String, default: null },
    reviewedAt: { type: Date, default: null },
    reviewChannelId: { type: String, default: null },
    reviewMessageId: { type: String, default: null },
  },
  { timestamps: true }
);

// Documents without expiresAt (submitted reports) are never touched by the TTL
bugReportSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// One draft per user per server, even on double clicks
bugReportSchema.index(
  { guildId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { status: "draft" } }
);

module.exports =
  mongoose.models.BugReport || mongoose.model("BugReport", bugReportSchema);