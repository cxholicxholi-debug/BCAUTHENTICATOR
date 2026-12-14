const {
  PermissionFlagsBits,
  ModalBuilder,
  LabelBuilder,
  TextInputBuilder,
  TextInputStyle,
  TextDisplayBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require("discord.js");

const GameBanRequest = require("../schemas/gamebanrequests");
const { section } = require("./settings");
const { respond } = require("./ui");

const DRAFT_TTL_MS = 60 * 60 * 1000; // progress is kept for 1 hour
const LOCK_MS = 60 * 1000; // a stuck submit lock can be reclaimed after 60s

const cfg = () => section("gameBan");
const isStaff = (member) => Boolean(cfg().staffRoleId && member?.roles?.cache?.has(cfg().staffRoleId));

const YES_NO = [
  { label: "Yes", value: "yes" },
  { label: "No", value: "no" },
];

const DURATIONS = [0, 1, 3, 7, 14, 30, 60, 90, 180, 365].map((d) => ({
  label: d === 0 ? "Permanent" : `${d} day${d === 1 ? "" : "s"}`,
  value: String(d),
}));

/*
 * Modals allow 5 top-level components, so the form is split into sections.
 * Roblox limits: public reason 400 chars, private reason 1000 chars.
 * `validate` returns an error string or null. Invalid answers are dropped, never saved.
 */
const steps = [
  {
    title: "Target",
    summary: "Who, proof and duration",
    intro: "Enter the Roblox account you're banning and attach your proof.",
    questions: [
      {
        id: "username",
        label: "Roblox username",
        description: "Exact username of the account to ban",
        type: "short",
        max: 20,
        validate: (v) =>
          /^[A-Za-z0-9_]{3,20}$/.test(v) ? null : "That doesn't look like a valid Roblox username (3-20 letters, numbers or underscores).",
      },
      {
        id: "proof",
        label: "Proof URL",
        description: "Must start with https://",
        type: "short",
        max: 300,
        validate: (v) => (/^https?:\/\/\S+$/i.test(v) ? null : "Proof must be a link starting with `https://` or `http://`."),
      },
      { id: "duration", label: "Ban duration", type: "select", options: DURATIONS },
      { id: "exalts", label: "Exclude alt accounts from this ban?", type: "select", options: YES_NO },
    ],
  },
  {
    title: "Reasons",
    summary: "Public and private reason",
    intro: "The public reason is shown to the banned player. The private reason is for staff only.",
    questions: [
      { id: "pubreason", label: "Public reason", description: "Shown to the banned player", type: "long", min: 5, max: 400 },
      { id: "privreason", label: "Private reason", description: "Only visible to staff", type: "long", min: 5, max: 1000 },
    ],
  },
];

const questions = steps.flatMap((s) => s.questions);

/* ---------- helpers ---------- */

function normalizeAnswers(answers) {
  if (answers instanceof Map) return Object.fromEntries(answers);
  return answers?.toObject?.() ?? answers ?? {};
}

const nextIncompleteStep = (answers) => steps.findIndex((s) => !s.questions.every((q) => answers?.[q.id]));

const getDraft = (guildId, userId) => GameBanRequest.findOne({ guildId, userId, status: "draft" });

/** Atomic lock: only one submit can hold it, so a ban is never applied twice. */
const claimDraft = (id) =>
  GameBanRequest.findOneAndUpdate(
    {
      _id: id,
      status: "draft",
      $or: [{ submittingAt: null }, { submittingAt: { $lt: new Date(Date.now() - LOCK_MS) } }],
    },
    { $set: { submittingAt: new Date(), expiresAt: new Date(Date.now() + 10 * 60_000) } },
    { new: true }
  );

const releaseDraft = (id) =>
  GameBanRequest.updateOne(
    { _id: id, status: "draft" },
    { $set: { expiresAt: new Date(Date.now() + DRAFT_TTL_MS) }, $unset: { submittingAt: 1 } }
  );

/* ---------- approval ---------- */

/** Bans need an approver once an approval channel is set in /settings. Clear it to ban immediately again. */
const approvalChannelId = () => cfg().approvalChannelId || null;
const approvalEnabled = () => Boolean(approvalChannelId());

/** Approver roles from /settings. Until some are set, only administrators can approve. */
function canApprove(member) {
  if (member?.permissions?.has(PermissionFlagsBits.Administrator)) return true;
  const roles = cfg().approverRoleIds ?? [];
  return roles.some((id) => member?.roles?.cache?.has(id));
}

/** Atomic lock on a pending request, so a double click (or two approvers) can't ban twice. */
const claimRequest = (id) =>
  GameBanRequest.findOneAndUpdate(
    {
      _id: id,
      status: "pending",
      $or: [{ submittingAt: null }, { submittingAt: { $lt: new Date(Date.now() - LOCK_MS) } }],
    },
    { $set: { submittingAt: new Date() } },
    { new: true }
  );

const releaseRequest = (id) => GameBanRequest.updateOne({ _id: id, status: "pending" }, { $unset: { submittingAt: 1 } });

/* ---------- modal ---------- */

function buildLabel(q, saved) {
  const label = new LabelBuilder().setLabel(q.label);
  if (q.description) label.setDescription(q.description);

  if (q.type === "select") {
    return label.setStringSelectMenuComponent(
      new StringSelectMenuBuilder()
        .setCustomId(q.id)
        .setPlaceholder("Choose one")
        .setRequired(true)
        .addOptions(
          q.options.map((o) =>
            new StringSelectMenuOptionBuilder().setLabel(o.label).setValue(o.value).setDefault(saved === o.value)
          )
        )
    );
  }

  const input = new TextInputBuilder()
    .setCustomId(q.id)
    .setStyle(q.type === "long" ? TextInputStyle.Paragraph : TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(q.max ?? 1000);
  if (q.min) input.setMinLength(q.min);
  if (saved) input.setValue(String(saved).slice(0, q.max ?? 1000));

  return label.setTextInputComponent(input);
}

function buildModal(stepIndex, answers = {}) {
  const step = steps[stepIndex];

  const modal = new ModalBuilder()
    .setCustomId(`gameban_modal:${stepIndex}`)
    .setTitle(`Game Ban · ${stepIndex + 1}/${steps.length}`)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${step.title}\n${step.intro}`));

  for (const q of step.questions) modal.addLabelComponents(buildLabel(q, answers[q.id]));
  return modal;
}

function readAnswers(fields, stepIndex) {
  const out = {};
  for (const q of steps[stepIndex].questions) {
    out[q.id] = q.type === "select" ? fields.getStringSelectValues(q.id)[0] : fields.getTextInputValue(q.id).trim();
  }
  return out;
}

/** Splits submitted answers into saveable ones and validation errors. */
function validateAnswers(stepIndex, submitted) {
  const valid = {};
  const invalid = [];
  const errors = [];

  for (const q of steps[stepIndex].questions) {
    const error = q.validate?.(submitted[q.id]);
    if (error) {
      invalid.push(q.id);
      errors.push(error);
    } else {
      valid[q.id] = submitted[q.id];
    }
  }
  return { valid, invalid, errors };
}

/** Used by the Start button and the Edit buttons. Must be the FIRST response. */
async function openStep(interaction, stepIndex) {
  if (!steps[stepIndex]) return respond(interaction, "error", "Unknown section.");
  if (!isStaff(interaction.member)) return respond(interaction, "error", "You do not have permission to submit game bans.");

  const draft = await getDraft(interaction.guildId, interaction.user.id);
  if (!draft) return respond(interaction, "warn", "Your request expired. Press **Game Ban** on the staff panel to begin again.");

  return interaction.showModal(buildModal(stepIndex, normalizeAnswers(draft.answers)));
}

/* ---------- Roblox ---------- */

async function lookupRobloxUser(username) {
  const res = await fetch("https://users.roblox.com/v1/usernames/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) throw Object.assign(new Error(`Roblox lookup failed (${res.status})`), { status: res.status });
  const json = await res.json();
  return json.data?.[0] ?? null;
}

function describeError(error) {
  const message = String(error?.message || "");
  const status = error?.response?.status ?? error?.status;
  const contact = cfg().maintainerId ? `<@${cfg().maintainerId}>` : "an administrator";

  if (/API key.*(missing|empty|not configured)|missing.*API key|OPENCLOUD_KEY|ROBLOX_API_KEY/i.test(message)) {
    return `**The Roblox Open Cloud API key is missing or not configured.**\nPlease DM ${contact} to fix this. Your answers have been kept, so you can retry afterwards.`;
  }
  if (status === 401 || /\b401\b|unauthorized|invalid.*API key|rejected.*API key/i.test(message)) {
    return `**The Roblox Open Cloud API key is invalid or has been rejected.**\nPlease DM ${contact} to fix this. Your answers have been kept, so you can retry afterwards.`;
  }
  if (status === 403 || /\b403\b|forbidden|lacks permission|not authorized/i.test(message)) {
    return `**The Roblox API key does not have permission to manage bans for this experience.**\nPlease DM ${contact} to fix the key permissions. Your answers have been kept.`;
  }
  if (status === 429) {
    return "**Roblox is rate limiting requests right now.** Wait a minute and press Submit Ban again. Your answers have been kept.";
  }
  return "**An unexpected error occurred while submitting the ban.**\nYour answers have been kept so you can retry. Please check the bot console for details.";
}

module.exports = {
  DRAFT_TTL_MS,
  steps,
  questions,
  cfg,
  isStaff,
  normalizeAnswers,
  nextIncompleteStep,
  getDraft,
  claimDraft,
  releaseDraft,
  approvalChannelId,
  approvalEnabled,
  canApprove,
  claimRequest,
  releaseRequest,
  buildModal,
  readAnswers,
  validateAnswers,
  openStep,
  lookupRobloxUser,
  describeError,
};
