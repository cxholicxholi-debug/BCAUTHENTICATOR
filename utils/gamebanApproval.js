const mongoose = require("mongoose");
const {
  ModalBuilder,
  LabelBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require("discord.js");

const GameBanRequest = require("../schemas/gamebanrequests");
const { canApprove, cfg } = require("./gamebanSystem");
const { requesterCard } = require("./gamebanUi");
const { respond, V2 } = require("./ui");

/**
 * Shared checks for the Approve and Deny buttons. Replies and returns null on failure.
 * Does NOT reply on success, so the caller can still showModal or defer.
 */
async function authorize(interaction) {
  const id = interaction.customId.split(":")[1];

  if (!mongoose.isValidObjectId(id)) {
    await respond(interaction, "error", "Invalid button.");
    return null;
  }
  if (!canApprove(interaction.member)) {
    await respond(interaction, "error", "Only approvers can approve or deny ban requests.");
    return null;
  }

  const request = await GameBanRequest.findOne({ _id: id, guildId: interaction.guildId });
  if (!request) {
    await respond(interaction, "error", "This request no longer exists.");
    return null;
  }
  return request;
}

const decidedLabel = (status) => (status === "applied" ? "approved" : status);

/** Approving is blocked for your own request unless you're an administrator, so nobody approves themselves. */
const isOwnRequest = (request, interaction) => request.userId === interaction.user.id;

function buildDenyModal(requestId) {
  return new ModalBuilder()
    .setCustomId(`gameban_denymodal:${requestId}`)
    .setTitle("Deny ban request")
    .addLabelComponents(
      new LabelBuilder()
        .setLabel("Reason (optional)")
        .setDescription("Sent to the staff member who asked for the ban")
        .setTextInputComponent(new TextInputBuilder().setCustomId("note").setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500))
    );
}

/** What went wrong while applying an approved ban, in words an approver can act on. */
function approvalError(error) {
  const message = String(error?.message || "");
  const status = error?.response?.status ?? error?.status;
  const contact = cfg().maintainerId ? `<@${cfg().maintainerId}>` : "an administrator";

  if (/API key.*(missing|empty|not configured)|missing.*API key/i.test(message)) return `The Roblox API key is missing. Please tell ${contact}.`;
  if (status === 401 || /\b401\b|unauthorized|rejected.*API key/i.test(message)) return `Roblox rejected the API key. Please tell ${contact}.`;
  if (status === 403 || /\b403\b|forbidden|lacks permission/i.test(message)) return `The Roblox API key can't manage bans for this experience. Please tell ${contact}.`;
  if (status === 429) return "Roblox is rate limiting requests. Wait a minute and try again.";
  return "An unexpected error occurred while applying the ban. Check the bot console for details.";
}

/** DMs the staff member who asked for the ban. Returns false when their DMs are closed. */
async function notifyRequester(client, request, guildName) {
  const user = await client.users.fetch(request.userId).catch(() => null);
  if (!user) return false;
  return user.send({ components: [requesterCard(request, guildName)], flags: V2 }).then(() => true, () => false);
}

module.exports = { authorize, decidedLabel, isOwnRequest, buildDenyModal, approvalError, notifyRequester };
