const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require("discord.js");

const ui = require("./bugReportUi");

const DRAFT_TTL_MS = 60 * 60 * 1000; // an unfinished draft is deleted after an hour

const questions = [
  {
    id: "description",
    label: "Bug description",
    inputLabel: "What is the bug?",
    placeholder: "Describe the bug you encountered.",
    style: "paragraph",
    min: 20,
    max: ui.LIMITS.answer,
    required: true,
  },
  {
    id: "steps",
    label: "Steps to reproduce",
    inputLabel: "How can we make it happen again?",
    placeholder: "1. Go to...\n2. Press...\n3. The bug appears.",
    style: "paragraph",
    min: 10,
    max: ui.LIMITS.answer,
    required: true,
  },
  {
    id: "expected",
    label: "Expected vs actual",
    inputLabel: "What should happen, and what happens?",
    placeholder: "Should: ...\nActually: ...",
    style: "paragraph",
    min: 10,
    max: ui.LIMITS.answer,
    required: true,
  },
  {
    id: "evidence",
    label: "Evidence",
    inputLabel: "Screenshot or video link (optional)",
    placeholder: "https://... (leave blank if you have none)",
    style: "short",
    min: 0,
    max: ui.LIMITS.evidence,
    required: false,
  },
];

// Each section is one popup (Discord allows up to 5 inputs per popup)
const steps = [
  { id: "details", title: "Bug details", questions: ["description", "steps"] },
  { id: "result", title: "Result and evidence", questions: ["expected", "evidence"] },
];

const byId = Object.fromEntries(questions.map((q) => [q.id, q]));

/** Draft document (or nothing) -> plain answers. */
function normalizeAnswers(draft) {
  return {
    description: draft?.description ?? "",
    steps: draft?.steps ?? "",
    expected: draft?.expected ?? "",
    evidence: draft?.evidence ?? ui.NO_EVIDENCE,
  };
}

/** The popup for one section, pre-filled with whatever the draft already has. */
function buildModal(stepIndex, answers = {}) {
  const step = steps[stepIndex];

  const modal = new ModalBuilder()
    .setCustomId(`bugreport_modal:${stepIndex}`)
    .setTitle(`Bug Report ${stepIndex + 1}/${steps.length}: ${step.title}`.slice(0, 45));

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

    const saved = id === "evidence" && answers[id] === ui.NO_EVIDENCE ? "" : answers[id];
    if (saved) input.setValue(String(saved).slice(0, q.max));

    modal.addComponents(new ActionRowBuilder().addComponents(input));
  }

  return modal;
}

/** Reads one section's popup. A blank evidence box means "no evidence". */
function readAnswers(fields, stepIndex) {
  const out = {};
  for (const id of steps[stepIndex].questions) {
    const value = fields.getTextInputValue(id).trim();
    out[id] = id === "evidence" && !value ? ui.NO_EVIDENCE : value;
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

    if (id === "evidence") {
      if (value !== ui.NO_EVIDENCE && !isHttpUrl(value)) {
        problems.push("The evidence link must start with `https://` or `http://`, or be left blank.");
      }
      continue;
    }

    if (value.length < q.min) {
      problems.push(`**${q.label}** needs at least ${q.min} characters.`);
    }
  }

  return problems;
}

const nextIncompleteStep = (done = []) => {
  const i = steps.findIndex((_, idx) => !done.includes(idx));
  return i;
};

/** Progress card while sections are missing, summary card once everything is done. */
function renderDraft(draft) {
  const done = draft?.stepsDone ?? [];
  const next = nextIncompleteStep(done);

  return next === -1
    ? ui.summaryCard({ steps, answers: normalizeAnswers(draft) })
    : ui.progressCard({ steps, done, next });
}

// Kept so an older index.js that still imports it doesn't crash.
// Bug reports no longer use DMs: delete the import and the call from index.js.
async function handleBugReportMessage() {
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
  handleBugReportMessage,
};