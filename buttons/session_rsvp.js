// session_rsvp:<sessionId>:<going|maybe|no>
const mongoose = require("mongoose");

const Session = require("../schemas/sessions");
const { sessionCard } = require("../utils/sessions");
const { respond, V2 } = require("../utils/ui");

const CHOICES = ["going", "maybe", "no"];

module.exports = {
  customID: "session_rsvp",

  async execute(interaction) {
    const [, id, choice] = interaction.customId.split(":");
    if (!mongoose.isValidObjectId(id) || !CHOICES.includes(choice)) return respond(interaction, "error", "Invalid button.");

    const userId = interaction.user.id;
    const current = await Session.findOne({ _id: id, status: "scheduled" });
    if (!current) return respond(interaction, "warn", "This session has already started or was cancelled.");

    // Pressing your current answer again takes it back. Pressing another one moves you.
    const update = current[choice].includes(userId)
      ? { $pull: { [choice]: userId } }
      : { $addToSet: { [choice]: userId }, $pull: Object.fromEntries(CHOICES.filter((c) => c !== choice).map((c) => [c, userId])) };

    const updated = await Session.findOneAndUpdate({ _id: id, status: "scheduled" }, update, { new: true });
    if (!updated) return respond(interaction, "warn", "This session has already started or was cancelled.");

    // Edits the card in place. Nobody is pinged by this.
    return interaction.update({ components: [sessionCard(updated)], flags: V2, allowedMentions: { parse: [] } });
  },
};
