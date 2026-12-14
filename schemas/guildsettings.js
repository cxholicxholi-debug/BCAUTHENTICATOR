const mongoose = require("mongoose");

const schema = new mongoose.Schema(
  {
    guildId: { type: String, required: true, unique: true },
    values: { type: mongoose.Schema.Types.Mixed, default: {} }, // { gameBan: { staffRoleId: "..." }, ... }
    updatedBy: String,
    legacySeeded: { type: Boolean, default: false }, // the original server's config.json values were copied in
  },
  { timestamps: true, minimize: false }
);

module.exports = mongoose.model("GuildSettings", schema);
