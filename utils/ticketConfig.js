const { ButtonStyle } = require("discord.js");

const { section } = require("./settings");
const customTypes = require("./ticketTypes");

const CLOSE_DELAY_MS = 10_000;

// Discord allows 40 components in one message, and every option on the panel uses a few of them
const MAX_TYPES = 10;

// Roles and categories come from /settings > Tickets (config.json is the fallback), so nothing is hardcoded here.
// They're getters so a change in /settings applies to the very next ticket, no restart needed.
const tickets = () => section("tickets");

/** A category that isn't set becomes undefined, so the channel is created without a parent instead of failing. */
const category = (...keys) => keys.map((k) => tickets()[k]).find(Boolean) || undefined;

function ticketType(base, categoryKeys, roleKeys) {
  return Object.defineProperties(
    { ...base },
    {
      categoryId: { get: () => category(...categoryKeys), enumerable: true },
      // The first role that is set wins, so a ticket type never ends up without a role to ping
      roleId: { get: () => roleKeys.map((k) => tickets()[k]).find(Boolean) || undefined, enumerable: true },
    }
  );
}

// The ticket types people can open. These are the ones shown on the panel, in this order.
// The internal keys (general, ia, dev) never change, so tickets and panels that already exist keep working.
const TICKET_TYPES = {
  general: ticketType(
    {
      key: "general",
      customId: "ticket_general",
      label: "General Support",
      description: "Ask a question or get help from staff.",
      emoji: "💬",
      prefix: "support",
      buttonStyle: ButtonStyle.Success,
      color: 0x57f287,
    },
    ["generalCategoryId"],
    ["staffRoleId"]
  ),
  // Staff Report (key "ia" is the old Internal Affairs option)
  ia: ticketType(
    {
      key: "ia",
      customId: "ticket_IA",
      label: "Staff Report",
      description: "Report a staff member.",
      emoji: "🚨",
      prefix: "report",
      buttonStyle: ButtonStyle.Danger,
      color: 0xed4245,
    },
    ["iaCategoryId"],
    ["iaRoleId"]
  ),
  // Other (key "dev" is the old Development Team option)
  dev: ticketType(
    {
      key: "dev",
      customId: "ticket_dev",
      label: "Other",
      description: "Anything that doesn't fit the other options.",
      emoji: "📩",
      prefix: "other",
      buttonStyle: ButtonStyle.Secondary,
      color: 0x9b59b6,
    },
    // appealCategoryId is the old name of this setting, kept so nothing breaks if it was saved with /settings before
    ["devCategoryId", "appealCategoryId"],
    ["devRoleId", "staffRoleId"]
  ),
};

// Types that can no longer be opened but may still exist in the database, so old tickets can still be claimed and closed.
// Punishment appeals now have their own system (the ban appeal panel).
const LEGACY_TYPES = {
  appeal: ticketType(
    {
      key: "appeal",
      customId: "ticket_appeal",
      label: "Punishment Appeal",
      description: "Appeal a punishment you received.",
      emoji: "⚖️",
      prefix: "appeal",
      buttonStyle: ButtonStyle.Danger,
      color: 0xfaa61a,
    },
    ["appealCategoryId"],
    ["staffRoleId"]
  ),
};

const ALIASES = { "staff report": "ia", other: "dev", "general support": "general" };

/** Everything people can open in a server: the built-in options first, then the ones made with /ticket-option. */
const listTypes = (guildId) => [...Object.values(TICKET_TYPES), ...customTypes.active(guildId)];

/** An option that can be opened right now, or null. */
function getType(key, guildId) {
  const builtIn = TICKET_TYPES[key];
  if (builtIn) return builtIn;
  const custom = customTypes.find(key, { guildId });
  return custom ?? null;
}

/**
 * Finds a ticket type by its key, including legacy and deleted ones, so tickets opened before a change
 * can still be claimed and closed.
 */
function resolveType(value) {
  const key = String(value ?? "").toLowerCase();
  const resolved = ALIASES[key] ?? key;
  return TICKET_TYPES[resolved] ?? LEGACY_TYPES[resolved] ?? customTypes.find(resolved, { includeDeleted: true }) ?? null;
}

/** Staff = has the ticket type's role or the global staff role. */
function isStaff(member, type) {
  const { staffRoleId } = tickets();
  return Boolean(
    (staffRoleId && member.roles.cache.has(staffRoleId)) ||
      (type?.roleId && member.roles.cache.has(type.roleId))
  );
}

module.exports = { TICKET_TYPES, LEGACY_TYPES, CLOSE_DELAY_MS, MAX_TYPES, listTypes, getType, resolveType, isStaff };