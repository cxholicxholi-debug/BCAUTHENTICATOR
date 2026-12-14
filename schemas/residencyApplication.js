const mongoose = require("mongoose");

const ResidencyApplicationSchema = new mongoose.Schema({
  GuildID: {            // The Discord server ID where the application was submitted
    type: String,
    required: true,
  },
  UserID: {             // Discord user ID of the applicant
    type: String,
    required: true,
  },
  RobloxLink: {         // Roblox profile link
    type: String,
    required: true,
  },
  RobloxUsername: {     // Roblox username
    type: String,
    required: true,
  },
  DiscordID: {          // Discord user ID input by user (optional redundancy)
    type: String,
    required: true,
  },
  MessageID: {          // The message ID of the embed in staff channel
    type: String,
    required: true,
  },
  Status: {             // Application status: pending/approved/denied
    type: String,
    enum: ["Pending", "Approved", "Denied"],
    default: "Pending",
  },
  SubmittedAt: {        // Timestamp of submission
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("ResidencyApplication", ResidencyApplicationSchema);