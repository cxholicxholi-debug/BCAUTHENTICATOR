const { Schema, model } = require("mongoose");

const verifyAudit = new Schema({
  Guild: { type: String, required: true, index: true },
  Action: { type: String, required: true }, // verify, force, unlink, sync, restore, lockout, blacklist...
  User: { type: String, default: null, index: true },
  RobloxId: { type: Number, default: null },
  Actor: { type: String, default: null },
  Detail: { type: String, default: null },
  // Entries delete themselves after 180 days
  createdAt: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 180 } },
});

module.exports = model("verifyAudit", verifyAudit);