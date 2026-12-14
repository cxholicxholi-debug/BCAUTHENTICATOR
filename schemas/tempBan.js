const { Schema, model } = require("mongoose");

const banSchema = new Schema({
  Guild: String,
  User: String,
  BanTime: Number,
});

module.exports = model("tempban", banSchema);