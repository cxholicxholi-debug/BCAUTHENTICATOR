const { decideLoa } = require("../utils/loaDecision");

module.exports = {
  customID: "loa_approve", // handles loa_approve:<userId>
  execute: (interaction) => decideLoa(interaction, true),
};
