const { Schema, model } = require("mongoose");

const verifyBlacklist = new Schema({
  Guild: { type: String, required: true },
  Type: { type: String, enum: ["discord", "roblox"], required: true },
  Target: { type: String, required: true },
  Label: { type: String, default: null }, // Roblox username, for display
  Reason: { type: String, default: "No reason given" },
  AddedBy: { type: String, required: true },
  AddedAt: { type: Date, default: Date.now },
});

verifyBlacklist.index({ Guild: 1, Type: 1, Target: 1 }, { unique: true });

module.exports = model("verifyBlacklist", verifyBlacklist);