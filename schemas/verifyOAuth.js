const { Schema, model } = require("mongoose");

// One pending "Sign in with Roblox" attempt. It is deleted the moment the sign-in comes back,
// and the database removes it by itself after ExpiresAt, so nothing sensitive is kept.
const verifyOAuth = new Schema({
  State: { type: String, required: true, unique: true }, // random value that ties the Roblox redirect back to this attempt
  Guild: { type: String, required: true },
  User: { type: String, required: true },
  Verifier: { type: String, required: true }, // PKCE secret, only used to redeem the one-time code
  AppId: { type: String, required: true }, // lets the bot update the private message in Discord when sign-in finishes
  Token: { type: String, required: true },
  ExpiresAt: { type: Date, required: true, index: { expires: 0 } },
});

verifyOAuth.index({ Guild: 1, User: 1 });

module.exports = model("verifyOAuth", verifyOAuth);