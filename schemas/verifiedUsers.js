const { Schema, model } = require("mongoose");

const verifiedUsers = new Schema({
  Guild: { type: String, required: true },
  User: { type: String, required: true },
  RobloxId: { type: Number, required: true },
  Username: { type: String, required: true },
  DisplayName: { type: String, default: null },
  Rank: { type: Number, default: null }, // rank in the "required group" from /verify config, if set
  // Snapshot of the member's ranks, used by auto-restore on rejoin
  Groups: { type: [{ _id: false, GroupId: Number, Rank: Number, RankName: String }], default: [] },
  Method: { type: String, enum: ["bio", "force", "oauth"], default: "bio" },
  VerifiedBy: { type: String, default: null }, // staff ID for forced links
  VerifiedAt: { type: Date, default: Date.now },
  SyncedAt: { type: Date, default: Date.now },
});

verifiedUsers.index({ Guild: 1, User: 1 }, { unique: true });
verifiedUsers.index({ Guild: 1, RobloxId: 1 }, { unique: true });

module.exports = model("verifiedUsers", verifiedUsers);