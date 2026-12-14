const mongoose = require("mongoose");

const NO_REFERENCE = "No reference provided";

const suggestionSchema = new mongoose.Schema(
  {
    guildId: { type: String, required: true },
    userId: { type: String, required: true },

    // Empty while the suggestion is still a draft; checked again when it's submitted
    suggestion: { type: String, default: "" },
    improvement: { type: String, default: "" },
    reference: { type: String, default: NO_REFERENCE },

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

// Documents without expiresAt (submitted suggestions) are never touched by the TTL
suggestionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// One draft per user per server, even on double clicks
suggestionSchema.index(
  { guildId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { status: "draft" } }
);

module.exports =
  mongoose.models.Suggestion || mongoose.model("Suggestion", suggestionSchema);