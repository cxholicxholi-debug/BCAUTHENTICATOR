const { Schema, model } = require("mongoose");

const verifySchema = new Schema({
  Guild: { type: String, required: true, unique: true },
  Channel: { type: String, required: true },
  Role: { type: String, required: true },
  Logs: { type: String, required: true },

  UnverifiedRole: { type: String, default: null },
  Enabled: { type: Boolean, default: true },
  NicknameTemplate: { type: String, default: "{roblox}" },
  NicknameNoRank: { type: String, default: "{roblox}" }, // used when {rank} is in the template but the member has no rank
  NicknameGroupId: { type: Number, default: null },      // group the {rank} text comes from (falls back to the required group)
  MinAccountAgeDays: { type: Number, default: 0 },

  GroupId: { type: Number, default: null },
  GroupName: { type: String, default: null },
  GroupRequired: { type: Boolean, default: false },

  AutoRestore: { type: Boolean, default: true },
  CodeTtlMinutes: { type: Number, default: 10 },
  MaxAttempts: { type: Number, default: 5 },
});

module.exports = model("verifySchema", verifySchema);