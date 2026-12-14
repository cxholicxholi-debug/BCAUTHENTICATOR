const { decideLoa } = require("../utils/loaDecision");

module.exports = {
  customID: "loa_decline", // handles loa_decline:<userId>
  execute: (interaction) => decideLoa(interaction, false),
};
