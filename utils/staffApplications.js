const {
  ModalBuilder,
  LabelBuilder,
  TextInputBuilder,
  TextInputStyle,
  TextDisplayBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require("discord.js");

const StaffApplication = require("../schemas/staffapplications");
const { V2, respond } = require("./ui");
const ui = require("./staffApplicationUi");

const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

const YES_NO = ["Yes", "No"];

/*
 * Modals allow 5 top-level components, so the form is split into sections.
 * Label max 45 chars, description max 100 chars (Discord limits).
 * Select answers are stored as their label ("Yes", "Good"...), so no typo-validation is needed.
 */
const steps = [
  {
    title: "Basics",
    summary: "Roblox account, mic and stress",
    intro: "Your Discord account is detected automatically, no need to enter your ID.",
    questions: [
      { id: "roblox", label: "Roblox username and ID", description: "Example: Lloyd | 123456", type: "short", max: 100 },
      { id: "microphone", label: "Do you have a microphone?", type: "select", options: YES_NO },
      { id: "other_staff", label: "Staff in another community?", type: "select", options: YES_NO },
      { id: "stress", label: "How well do you handle stress?", type: "select", options: ["Good", "Somewhat good", "Terribly"] },
    ],
  },
  {
    title: "About you",
    summary: "Motivation and experience",
    intro: "Write at least 2 sentences for each answer.",
    questions: [
      { id: "reason", label: "Why are you applying?", type: "long", min: 40 },
      { id: "experience", label: "Staff experience", description: "List it and say why you should be staff here", type: "long", min: 40 },
      { id: "team_role", label: "What does our staff team do?", description: "What do they assist the community with?", type: "long", min: 40 },
      { id: "support_intro", label: "Ticket introduction", description: "How would you formally introduce yourself in a ticket?", type: "long", min: 20 },
    ],
  },
  {
    title: "Scenarios",
    summary: "How you'd handle situations",
    intro: "Explain each step you would take, who you would contact, and what you would NOT do.",
    questions: [
      { id: "scenario_flying", label: "Scenario: player flying", description: "You see a player flying in the game. What do you do?", type: "long", min: 60 },
      { id: "scenario_senior_abuse", label: "Scenario: Senior Mod abusing", description: "A Senior Moderator is abusing permissions. What do you do?", type: "long", min: 60 },
      { id: "scenario_ia_abuse", label: "Scenario: IA / Admin abusing", description: "An Internal Affairs member or Admin is abusing permissions.", type: "long", min: 60 },
      { id: "scenario_no_evidence", label: "Scenario: cheater, no evidence", description: "You suspect cheating but have no evidence. What do you do?", type: "long", min: 60 },
    ],
  },
];

const questions = steps.flatMap((s) => s.questions);

/* ---------- helpers ---------- */

/** Answers may be a plain object, a Map or a mongoose subdocument. */
function normalizeAnswers(answers) {
  if (answers instanceof Map) return Object.fromEntries(answers);
  return answers?.toObject?.() ?? answers ?? {};
}

/** Index of the first section with a missing answer, or -1 when everything is filled in. */
const nextIncompleteStep = (answers) =>
  steps.findIndex((s) => !s.questions.every((q) => answers?.[q.id]));

const getDraft = (guildId, userId) => StaffApplication.findOne({ guildId, userId, status: "draft" });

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
            new StringSelectMenuOptionBuilder().setLabel(o).setValue(o).setDefault(saved === o)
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
    .setCustomId(`staff_application_modal:${stepIndex}`)
    .setTitle(`Staff Application · ${stepIndex + 1}/${steps.length}`)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`### ${step.title}\n${step.intro}`));

  for (const q of step.questions) modal.addLabelComponents(buildLabel(q, answers[q.id]));
  return modal;
}

function readAnswers(fields, stepIndex) {
  const out = {};
  for (const q of steps[stepIndex].questions) {
    out[q.id] =
      q.type === "select" ? fields.getStringSelectValues(q.id)[0] : fields.getTextInputValue(q.id).trim();
  }
  return out;
}

/** Shared by the Continue button and the "Edit a section" menu. Must be the FIRST response. */
async function openStep(interaction, stepIndex) {
  if (!steps[stepIndex]) return respond(interaction, "error", "Unknown section.");

  const draft = await getDraft(interaction.guildId, interaction.user.id);
  if (!draft) return respond(interaction, "warn", "Your draft expired. Press **Apply for Staff** to start again.");

  return interaction.showModal(buildModal(stepIndex, normalizeAnswers(draft.answers)));
}

/* ---------- review channel ---------- */

/** Answer cards first, decision card (with buttons) last. Returns the decision message. */
async function postApplicationForReview(channel, app, applicant) {
  const cards = ui.answerCards(questions, normalizeAnswers(app.answers), {
    heading: "## 📝 Staff Application Answers",
  });

  for (const card of cards) {
    await channel.send({ components: [card], flags: V2, allowedMentions: { parse: [] } });
  }

  return channel.send({
    components: [ui.decisionCard(app, { avatarURL: applicant?.displayAvatarURL({ size: 128 }) })],
    flags: V2,
    allowedMentions: { parse: [] },
  });
}

module.exports = {
  DRAFT_TTL_MS,
  steps,
  questions,
  normalizeAnswers,
  nextIncompleteStep,
  getDraft,
  buildModal,
  readAnswers,
  openStep,
  postApplicationForReview,
};