const mongoose = require("mongoose");

const punishmentsSchema = new mongoose.Schema({
  User: {
    type: String,
    required: true,
    unique: true,
  },

  Ban: {
    type: Boolean,
    default: false,
  },

  Kick: {
    type: Boolean,
    default: false,
  },

  Reason: {
    type: String,
    default: "No reason provided",
  },

  Moderator: {
    type: String,
    default: null,
  },

  Date: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("punishments", punishmentsSchema);