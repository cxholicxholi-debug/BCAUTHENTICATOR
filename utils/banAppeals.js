// utils/banAppeals.js
const mongoose = require("mongoose");
const { section } = require("./settings");
const {
  ModalBuilder,
  LabelBuilder,
  TextInputBuilder,
  TextInputStyle,
  TextDisplayBuilder,
  PermissionFlagsBits,
} = require("discord.js");

const BanAppeal = require("../schemas/banappeals");
const { resultCard } = require("./banAppealUi");
const { respond, V2 } = require("./ui");

const DRAFT_TTL_MS = 60 * 60 * 1000;
const USERNAME = /^[A-Za-z0-9_]{3,20}$/;

const cfg = () => section("banAppeals");

const canReview = (member) => {
  const roles = cfg().reviewRoleIds ?? [];
  if (roles.length) return roles.some((id) => member?.roles?.cache?.has(id));
  return member?.permissions?.has(PermissionFlagsBits.ManageGuild); // fallback when no roles are configured
};

/* ---------- appeal form ---------- */

function field({ id, label, description, style, min, max, required = true, value }) {
  const input = new TextInputBuilder().setCustomId(id).setStyle(style).setRequired(required).setMaxLength(max);
  if (min) input.setMinLength(min);
  if (value) input.setValue(String(value).slice(0, max));

  const l = new LabelBuilder().setLabel(label).setTextInputComponent(input);
  if (description) l.setDescription(description);
  return l;
}

function buildAppealModal(a = {}) {
  return new ModalBuilder()
    .setCustomId("ban_appeal_modal")
    .setTitle("Game Ban Appeal")
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent("Be honest and detailed. Appeals with false information are denied.")
    )
    .addLabelComponents(
      field({ id: "username", label: "Roblox username", description: "The exact account that was banned", style: TextInputStyle.Short, max: 20, value: a.username }),
      field({ id: "ban_reason", label: "Why do you think you were banned?", style: TextInputStyle.Paragraph, min: 10, max: 500, value: a.ban_reason }),
      field({ id: "appeal", label: "Why should we unban you?", style: TextInputStyle.Paragraph, min: 40, max: 1000, value: a.appeal }),
      field({ id: "extra", label: "Anything else we should know?", description: "Optional. Links to evidence are welcome", style: TextInputStyle.Paragraph, max: 500, required: false, value: a.extra })
    );
}

function readAppealAnswers(fields) {
  const get = (id) => fields.getTextInputValue(id).trim();
  return { username: get("username"), ban_reason: get("ban_reason"), appeal: get("appeal"), extra: get("extra") };
}

function buildDenyModal(appealId) {
  return new ModalBuilder()
    .setCustomId(`ban_appeal_denymodal:${appealId}`)
    .setTitle("Deny Appeal")
    .addLabelComponents(
      field({ id: "note", label: "Reason (optional)", description: "Sent to the player in a DM", style: TextInputStyle.Paragraph, max: 500, required: false })
    );
}

/* ---------- review helpers ---------- */

/**
 * Shared checks for the review buttons. Replies and returns null on failure.
 * Does NOT reply on success, so the caller can still showModal / defer.
 */
async function authorize(interaction) {
  const id = interaction.customId.split(":")[1];

  if (!mongoose.isValidObjectId(id)) {
    await respond(interaction, "error", "Invalid appeal button.");
    return null;
  }
  if (!canReview(interaction.member)) {
    await respond(interaction, "error", "You don't have permission to review ban appeals.");
    return null;
  }

  const appeal = await BanAppeal.findOne({ _id: id, guildId: interaction.guildId });
  if (!appeal) {
    await respond(interaction, "error", "This appeal no longer exists.");
    return null;
  }
  return appeal;
}

/** Atomic pending -> approved/denied, so two reviewers can never both decide. */
const claimAppeal = (id, status, reviewedBy, note = null) =>
  BanAppeal.findOneAndUpdate(
    { _id: id, status: "pending" },
    { $set: { status, reviewedBy, reviewedAt: new Date(), reviewNote: note } },
    { new: true }
  );

/** DMs the player. Returns false when their DMs are closed. */
async function notifyAppellant(client, appeal, guildName) {
  const user = await client.users.fetch(appeal.userId).catch(() => null);
  if (!user) return false;

  return user
    .send({ components: [resultCard(appeal, guildName)], flags: V2 })
    .then(() => true, () => false);
}

module.exports = {
  DRAFT_TTL_MS,
  USERNAME,
  cfg,
  canReview,
  buildAppealModal,
  readAppealAnswers,
  buildDenyModal,
  authorize,
  claimAppeal,
  notifyAppellant,
};