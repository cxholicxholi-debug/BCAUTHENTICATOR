const mongoose = require("mongoose");

// One counter per server so case numbers go 1, 2, 3... (atomic, so two moderators can't get the same number)
const Counter = mongoose.model(
  "InfractionCounter",
  new mongoose.Schema({ _id: String, seq: { type: Number, default: 0 } })
);

const schema = new mongoose.Schema(
  {
    guildId: { type: String, required: true },
    caseId: { type: Number, required: true },
    userId: { type: String, required: true }, // the staff member it was issued to
    type: { type: String, enum: ["warning", "strike", "suspension", "demotion", "note"], required: true },
    reason: { type: String, required: true },
    proof: { type: String, default: null },
    issuedBy: { type: String, required: true },
    // Removed infractions are kept for the audit trail but stop counting
    active: { type: Boolean, default: true },
    removedBy: { type: String, default: null },
    removedAt: { type: Date, default: null },
    removeReason: { type: String, default: null },
  },
  { timestamps: true }
);

schema.index({ guildId: 1, caseId: 1 }, { unique: true });
schema.index({ guildId: 1, userId: 1 });

schema.statics.nextCaseId = async function (guildId) {
  const counter = await Counter.findOneAndUpdate({ _id: guildId }, { $inc: { seq: 1 } }, { new: true, upsert: true });
  return counter.seq;
};

module.exports = mongoose.model("Infraction", schema);
