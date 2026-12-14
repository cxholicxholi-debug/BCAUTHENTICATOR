// Every setting the /settings menu can edit. Add a field here and it shows up automatically.
// Types: role | roles | channel | user | number | text
const { ChannelType } = require("discord.js");
const { DIRECTORIES, LINK_TYPES, NOTE, fieldKey } = require("./directoryEntries");

const TEXT_CHANNELS = [ChannelType.GuildText, ChannelType.GuildAnnouncement];
const CATEGORIES = [ChannelType.GuildCategory];
const reviewChannel = (what) => ({ label: "Review channel", type: "channel", channelTypes: TEXT_CHANNELS, description: `Where ${what} are sent` });
const reviewRoles = (what) => ({ label: "Reviewer roles", type: "roles", description: `Roles allowed to review ${what}` });

// Directory validators (empty values are allowed so a field can be cleared)
const httpsOnly = (v) => (!v || /^https:\/\/\S+$/i.test(v) ? null : "Enter a link starting with https://");
const hexColor = (v) => (!v || /^#?[0-9a-f]{6}$/i.test(v) ? null : "Enter a hex color like #28457A");
const emojiOk = (v) => (!v || /^<a?:\w{2,32}:\d{17,20}>$/.test(v) || v.length <= 8 ? null : "Use an emoji or a custom one like <:name:123456789012345678>");

const directoryEntryFields = (entries) => {
  const fields = {};
  for (const e of entries) {
    fields[fieldKey(e.id, "name")] = {
      label: `${e.short} name`, type: "text", max: 60,
      description: `Display name (default: ${e.name})`.slice(0, 100),
    };
    for (const type of e.links) {
      fields[fieldKey(e.id, type)] = {
        label: `${e.short} ${LINK_TYPES[type].label}`, type: "text", max: 300,
        description: `${LINK_TYPES[type].text} link. Leave empty to hide it`,
        validate: httpsOnly,
      };
    }
  }
  return fields;
};

const directoryTextFields = () => {
  const fields = {};
  for (const d of DIRECTORIES) {
    fields[`${d.id}Title`] = { label: `${d.name} title`, type: "text", max: 80, description: `Embed title (default: ${d.title})`.slice(0, 100) };
    fields[`${d.id}Desc`] = { label: `${d.name} description`, type: "text", max: 500, description: "Text under the title. Leave empty for the default" };
  }
  fields.noteTitle = { label: "Note title", type: "text", max: 80, description: `Default: ${NOTE.title}` };
  fields.noteText = { label: "Note text", type: "text", max: 600, description: "The important note at the bottom. Leave empty for the default" };
  return fields;
};

const REGISTRY = {
  ssu: {
    label: "SSU",
    description: "Server start-up announcements",
    fields: {
      allowedRoleId: { label: "Host role", type: "role", description: "Role allowed to run /ssu" },
      channelId: { label: "Announcement channel", type: "channel", channelTypes: TEXT_CHANNELS, description: "Where SSU announcements are posted" },
      gameUrl: {
        label: "Game link", type: "text", max: 300, description: "Link on the Join Game button",
        validate: (v) => (/^https:\/\/\S+$/i.test(v) ? null : "Enter a link starting with https://"),
      },
      cooldownHours: { label: "Cooldown (hours)", type: "number", min: 0, max: 168, description: "Time between SSUs per host. 0 = no cooldown" },
    },
  },

  gameBan: {
    label: "Game Ban",
    description: "Staff ban panel",
    fields: {
      staffRoleId: { label: "Staff role", type: "role", description: "Role allowed to submit game bans" },
      logChannelId: { label: "Log channel", type: "channel", channelTypes: TEXT_CHANNELS, description: "Where submitted bans are logged" },
      verifyChannelId: { label: "Verify channel", type: "channel", channelTypes: TEXT_CHANNELS, description: "Shown to unverified users" },
      maintainerId: { label: "Maintainer", type: "user", description: "Pinged in setup error messages" },
      approvalChannelId: { label: "Approval channel", type: "channel", channelTypes: TEXT_CHANNELS, description: "Ban requests are posted here for approval. Leave empty to apply bans immediately" },
      approverRoleIds: { label: "Approver roles", type: "roles", description: "Roles allowed to approve or deny ban requests" },
    },
  },

  banAppeals: {
    label: "Ban Appeals",
    description: "Player ban appeals",
    fields: {
      reviewChannelId: reviewChannel("appeals"),
      reviewRoleIds: reviewRoles("appeals (unban or deny)"),
      cooldownDays: { label: "Cooldown (days)", type: "number", min: 0, max: 90, description: "Wait after a denial. 0 = no cooldown" },
    },
  },

  loa: {
    label: "LOA",
    description: "Leave of absence requests",
    fields: { reviewChannelId: reviewChannel("LOA requests"), reviewRoleIds: reviewRoles("LOA requests") },
  },

  staffApplications: {
    label: "Staff Applications",
    description: "Staff application system",
    fields: {
      reviewChannelId: reviewChannel("applications"),
      reviewRoleIds: reviewRoles("applications"),
      acceptedRoleId: { label: "Accepted role", type: "role", description: "Given automatically when an application is approved" },
    },
  },

  suggestions: {
    label: "Suggestions",
    description: "Community suggestions",
    fields: {
      panelChannelId: { label: "Panel channel", type: "channel", channelTypes: TEXT_CHANNELS, description: "Where the suggestion panel is posted" },
      reviewChannelId: reviewChannel("suggestions"),
      reviewRoleIds: reviewRoles("suggestions"),
    },
  },

  bugReports: {
    label: "Bug Reports",
    description: "Bug report system",
    fields: { reviewChannelId: reviewChannel("bug reports"), reviewRoleIds: reviewRoles("bug reports") },
  },

  hiring: {
    label: "Developer hiring",
    description: "The role /hire-developer gives",
    fields: {
      developerRoleId: { label: "Developer role", type: "role", description: "Given to members by /hire-developer" },
    },
  },

  moderation: {
    label: "Moderation",
    description: "Ban, warn and kick logs",
    fields: {
      logChannelId: { label: "Log channel", type: "channel", channelTypes: TEXT_CHANNELS, description: "Where bans, warns and kicks are logged" },
      reportChannelId: { label: "Report channel", type: "channel", channelTypes: TEXT_CHANNELS, description: "Where reported messages are sent" },
    },
  },

  tickets: {
    label: "Tickets",
    description: "Ticket categories, team roles and transcripts",
    fields: {
      staffRoleId: { label: "Staff role", type: "role", description: "Can see and manage every ticket type" },
      iaRoleId: { label: "Internal Affairs role", type: "role", description: "Can see Internal Affairs tickets" },
      devRoleId: { label: "Development team role", type: "role", description: "Pinged and given access to Development Team tickets" },
      devCategoryId: { label: "Development category", type: "channel", channelTypes: CATEGORIES, description: "Where Development Team tickets are created" },
      generalCategoryId: { label: "Support category", type: "channel", channelTypes: CATEGORIES, description: "Where general support tickets are created" },
      iaCategoryId: { label: "Internal Affairs category", type: "channel", channelTypes: CATEGORIES, description: "Where Internal Affairs tickets are created" },
      logChannelId: { label: "Transcript channel", type: "channel", channelTypes: TEXT_CHANNELS, description: "Closed ticket transcripts are saved here" },
    },
  },

  infractions: {
    label: "Infractions",
    description: "Staff warnings, strikes and discipline",
    fields: {
      managerRoleIds: { label: "Manager roles", type: "roles", description: "Roles allowed to issue and remove infractions" },
      alertRoleId: { label: "Alert role", type: "role", description: "Pinged when someone reaches the strike limit" },
      logChannelId: { label: "Log channel", type: "channel", channelTypes: TEXT_CHANNELS, description: "Where infractions and alerts are posted" },
      strikeThreshold: { label: "Strike limit", type: "number", min: 1, max: 10, description: "Active strikes that trigger an alert" },
    },
  },

  sessions: {
    label: "Sessions",
    description: "Trainings and events with RSVPs",
    fields: {
      channelId: { label: "Default channel", type: "channel", channelTypes: TEXT_CHANNELS, description: "Where sessions are announced" },
      hostRoleIds: { label: "Host roles", type: "roles", description: "Roles allowed to create sessions" },
      reminderMinutes: { label: "Reminder (minutes)", type: "number", min: 1, max: 120, description: "How long before the start to remind attendees" },
    },
  },

  antiRaid: {
    label: "Anti-Nuke",
    description: "Security alerts",
    fields: {
      logChannelId: { label: "Security log channel", type: "channel", channelTypes: TEXT_CHANNELS, description: "Where anti-nuke alerts are posted" },
      unlockRoleId: { label: "Unlock role", type: "role", description: "Can run /enableupdate after a lockdown (the server owner always can)" },
    },
  },

  roblox: {
    label: "Roblox",
    description: "Your game's universe (set the API key with /set-api-key)",
    fields: {
      universeId: {
        label: "Universe ID", type: "text", max: 20, description: "The Roblox universe ID used for bans, kicks and player counts",
        validate: (v) => (/^\d{5,20}$/.test(v) ? null : "Enter the numeric universe ID."),
      },
    },
  },

  branding: {
    label: "Branding",
    description: "Community name shown on panels and forms",
    fields: {
      serverName: { label: "Community name", type: "text", max: 60, description: "Shown on panels, forms and footers (default: British Columbia, Canada)" },
    },
  },

  wordFilter: {
    label: "Word Filter",
    description: "Delete messages that contain banned words",
    fields: {
      words: { label: "Banned words", type: "text", max: 200, description: "Comma separated, 3+ letters each. Leave empty to turn the filter off" },
      logChannelId: { label: "Log channel", type: "channel", channelTypes: TEXT_CHANNELS, description: "Where removed messages are logged" },
    },
  },

  // ───────── Directory ─────────
  directory: {
    label: "Directory",
    description: "Where the directory is posted, plus its look and text",
    fields: {
      channelId: { label: "Directory channel", type: "channel", channelTypes: TEXT_CHANNELS, description: "Where /directory post sends the directory" },
      color: { label: "Embed color", type: "text", max: 7, description: "Hex color of the directory embeds", validate: hexColor },
      noteColor: { label: "Note color", type: "text", max: 7, description: "Hex color of the important note", validate: hexColor },
      discordEmoji: { label: "Discord emoji", type: "text", max: 60, description: "Icon before Discord links", validate: emojiOk },
      robloxEmoji: { label: "Roblox emoji", type: "text", max: 60, description: "Icon before Roblox links", validate: emojiOk },
      linkEmoji: { label: "Link emoji", type: "text", max: 60, description: "Icon before rules and other links", validate: emojiOk },
      ...directoryTextFields(),
    },
  },

  ...Object.fromEntries(DIRECTORIES.map((d) => [d.section, {
    label: `Directory: ${d.name}`,
    description: `Names and links for the ${d.name} directory`,
    fields: directoryEntryFields(d.entries),
  }])),
};

/** Validates and converts what was typed into a text/number field. */
function parseValue(field, raw) {
  if (field.type === "number") {
    if (!/^\d+$/.test(raw)) return { error: "Enter a whole number." };
    const n = Number(raw);
    if (n < (field.min ?? 0) || n > field.max) return { error: `Enter a number between ${field.min ?? 0} and ${field.max}.` };
    return { value: n };
  }

  const error = field.validate?.(raw);
  if (error) return { error };
  return { value: field.normalize ? field.normalize(raw) : raw };
}

module.exports = { REGISTRY, SECTIONS: Object.keys(REGISTRY), parseValue };