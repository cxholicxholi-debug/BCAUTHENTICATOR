const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require("discord.js");

const ui = require("./suggestionUI");

const DRAFT_TTL_MS = 60 * 60 * 1000; // an unfinished draft is deleted after an hour

const questions = [
  {
    id: "suggestion",
    label: "Your suggestion",
    inputLabel: "What is your suggestion?",
    placeholder: "Describe your idea.",
    style: "paragraph",
    min: 15,
    max: ui.LIMITS.answer,
    required: true,
  },
  {
    id: "improvement",
    label: "How it improves the community",
    inputLabel: "How will it improve the community?",
    placeholder: `How will this improve ${ui.serverName()}?`,
    style: "paragraph",
    min: 15,
    max: ui.LIMITS.answer,
    required: true,
  },
  {
    id: "reference",
    label: "Photo reference",
    inputLabel: "Photo reference link (optional)",
    placeholder: "https://... (leave blank if you have none)",
    style: "short",
    min: 0,
    max: ui.LIMITS.reference,
    required: false,
  },
];

// One popup with all three questions (Discord allows up to 5 inputs per popup)
const steps = [{ id: "form", title: "Your suggestion", questions: ["suggestion", "improvement", "reference"] }];

const byId = Object.fromEntries(questions.map((q) => [q.id, q]));

/** Draft document (or nothing) -> plain answers. */
function normalizeAnswers(draft) {
  return {
    suggestion: draft?.suggestion ?? "",
    improvement: draft?.improvement ?? "",
    reference: draft?.reference ?? ui.NO_REFERENCE,
  };
}

/** The popup for one section, pre-filled with whatever the draft already has. */
function buildModal(stepIndex, answers = {}) {
  const step = steps[stepIndex];

  const modal = new ModalBuilder()
    .setCustomId(`suggestion_modal:${stepIndex}`)
    .setTitle(`${ui.serverName()} Suggestion`.slice(0, 45));

  for (const id of step.questions) {
    const q = byId[id];

    const input = new TextInputBuilder()
      .setCustomId(q.id)
      .setLabel(q.inputLabel.slice(0, 45))
      .setPlaceholder(q.placeholder.slice(0, 100))
      .setStyle(q.style === "short" ? TextInputStyle.Short : TextInputStyle.Paragraph)
      .setRequired(q.required)
      .setMaxLength(q.max);

    // Discord enforces the minimum inside the popup, and keeps what they typed if it's too short
    if (q.min > 0) input.setMinLength(q.min);

    const saved = id === "reference" && answers[id] === ui.NO_REFERENCE ? "" : answers[id];
    if (saved) input.setValue(String(saved).slice(0, q.max));

    modal.addComponents(new ActionRowBuilder().addComponents(input));
  }

  return modal;
}

/** Reads one section's popup. A blank reference box means "no reference". */
function readAnswers(fields, stepIndex) {
  const out = {};
  for (const id of steps[stepIndex].questions) {
    const value = fields.getTextInputValue(id).trim();
    out[id] = id === "reference" && !value ? ui.NO_REFERENCE : value;
  }
  return out;
}

function isHttpUrl(value) {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/** Problems with one section's answers. Empty array = the section is done. */
function validate(stepIndex, answers) {
  const problems = [];

  for (const id of steps[stepIndex].questions) {
    const q = byId[id];
    const value = answers[id] ?? "";

    if (id === "reference") {
      if (value !== ui.NO_REFERENCE && !isHttpUrl(value)) {
        problems.push("The reference link must start with `https://` or `http://`, or be left blank.");
      }
      continue;
    }

    if (value.length < q.min) {
      problems.push(`**${q.label}** needs at least ${q.min} characters.`);
    }
  }

  return problems;
}

const nextIncompleteStep = (done = []) => steps.findIndex((_, idx) => !done.includes(idx));

/** Progress card while something is missing, summary card once everything is done. */
function renderDraft(draft) {
  const done = draft?.stepsDone ?? [];
  const next = nextIncompleteStep(done);

  return next === -1
    ? ui.summaryCard({ steps, answers: normalizeAnswers(draft) })
    : ui.progressCard({ steps, done, next });
}

// Kept so an older index.js that still imports it doesn't crash.
// Suggestions no longer use DMs: delete the import and the call from index.js.
async function handleSuggestionMessage() {
  return false;
}

module.exports = {
  DRAFT_TTL_MS,
  steps,
  questions,
  normalizeAnswers,
  buildModal,
  readAnswers,
  validate,
  nextIncompleteStep,
  renderDraft,
  handleSuggestionMessage,
};