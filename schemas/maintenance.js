const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  Guild: String,
  Enabled: Boolean
});

module.exports = mongoose.model("maintenance", schema);