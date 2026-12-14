const GameBanRequest = require("../schemas/gamebanrequests");
const { approvalCard } = require("../utils/gamebanUi");
const { authorize, decidedLabel, notifyRequester } = require("../utils/gamebanApproval");
const { respond, notice, V2, EPHEMERAL_V2 } = require("../utils/ui");

module.exports = {
  customID: "gameban_denymodal", // handles gameban_denymodal:<requestId>

  async execute(interaction) {
    const request = await authorize(interaction);
    if (!request) return;

    const note = interaction.fields.getTextInputValue("note").trim() || null;

    // Only a request nobody is applying right now can be denied (an approval in progress can't be taken back)
    const denied = await GameBanRequest.findOneAndUpdate(
      { _id: request._id, status: "pending", submittingAt: null },
      { $set: { status: "denied", reviewedBy: interaction.user.id, reviewedAt: new Date(), reviewNote: note } },
      { new: true }
    );
    if (!denied) return respond(interaction, "warn", `This request was already ${decidedLabel(request.status)}, or is being approved right now.`);

    // The modal was opened from the approval card, so this edits that card in place and removes the buttons
    await interaction.update({ components: [approvalCard(denied)], flags: V2, allowedMentions: { parse: [] } });

    const dmSent = await notifyRequester(interaction.client, denied, interaction.guild.name);
    if (!dmSent) {
      await interaction
        .followUp({ components: [notice("info", "**Denied.** I couldn't DM the staff member (their DMs are closed).")], flags: EPHEMERAL_V2 })
        .catch(() => {});
    }
  },
};
