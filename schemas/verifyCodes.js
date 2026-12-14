const { Schema, model } = require("mongoose");

const verifyCodes = new Schema({
  Guild: { type: String, required: true },
  User: { type: String, required: true },
  Code: { type: String, required: true },
  RobloxId: { type: Number, required: true },
  Attempts: { type: Number, default: 0 },
  ExpiresAt: { type: Date, required: true, index: { expires: 0 } },
});

verifyCodes.index({ Guild: 1, User: 1 }, { unique: true });

module.exports = model("verifyCodes", verifyCodes);