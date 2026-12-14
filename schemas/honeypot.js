const { Schema, model } = require('mongoose');

const honeypotSchema = new Schema(
  {
    guildId: { type: String, required: true, unique: true, index: true },
    trapId: { type: String, required: true },
    logId: { type: String, required: true },
    action: {
      type: String,
      enum: ['softban', 'ban', 'kick', 'timeout'],
      default: 'softban',
    },
  },
  { timestamps: true },
);

module.exports = model('Honeypot', honeypotSchema);