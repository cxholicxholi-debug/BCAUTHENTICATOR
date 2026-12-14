const { Schema, model } = require("mongoose");

const bindSchema = new Schema({
  Guild: String,

  Binds: [
    {
      GroupId: String,
      MinRank: Number,
      MaxRank: Number,
      RoleIds: [String]
    }
  ]
});

module.exports = model("groupBinds", bindSchema);