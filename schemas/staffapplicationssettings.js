
const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    guildId: { type: String, required: true, unique: true },
    enabled: { type: Boolean, default: true },
    updatedBy: String,
    updatedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model("StaffApplicationSettings", schema);
