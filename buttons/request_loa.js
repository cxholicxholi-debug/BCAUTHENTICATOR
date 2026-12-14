const {
  ModalBuilder,
  LabelBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require("discord.js");

const { section } = require("../utils/settings");
const { respond } = require("../utils/ui");

const input = (id, style, max, min, placeholder) => {
  const t = new TextInputBuilder().setCustomId(id).setStyle(style).setRequired(true).setMaxLength(max);
  if (min) t.setMinLength(min);
  if (placeholder) t.setPlaceholder(placeholder);
  return t;
};

module.exports = {
  customID: "request_loa",

  async execute(interaction) {
    if (!interaction.inGuild()) {
      return respond(interaction, "error", "Please submit your LOA request from the server.");
    }

    const modal = new ModalBuilder()
      .setCustomId("loa_modal")
      .setTitle("Leave of Absence Request")
      .addLabelComponents(
        new LabelBuilder().setLabel("Name").setTextInputComponent(input("name", TextInputStyle.Short, 100, 0, "Enter your name")),
        new LabelBuilder().setLabel("Position").setTextInputComponent(input("position", TextInputStyle.Short, 100, 0, "Enter your position")),
        new LabelBuilder()
          .setLabel("Duration")
          .setDescription("Example: 9/02/26-1/01/27")
          .setTextInputComponent(input("duration", TextInputStyle.Short, 100)),
        new LabelBuilder().setLabel("Reason").setTextInputComponent(input("reason", TextInputStyle.Paragraph, 900, 10, "Why are you requesting an LOA?"))
      );

    return interaction.showModal(modal);
  },
};