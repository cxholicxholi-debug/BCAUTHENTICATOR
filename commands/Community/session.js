// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  ChannelType,
  MessageFlags,
} = require("discord.js");
const crypto = require("node:crypto");

const Session = require("../../schemas/sessions");
const { section } = require("../../utils/settings");
const { parseWhen, canHost, sessionCard, FORMATS } = require("../../utils/sessions");
const { respond, notice, V2 } = require("../../utils/ui");

const unix = (d) => Math.floor(new Date(d).getTime() / 1000);

module.exports = {
  data: new SlashCommandBuilder()
    .setName("session")
    .setDescription("Schedule trainings and events with RSVPs and reminders")
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((c) =>
      c
        .setName("create")
        .setDescription("Schedule a session")
        .addStringOption((o) => o.setName("title").setDescription("Name of the session").setRequired(true).setMaxLength(100))
        .addStringOption((o) => o.setName("when").setDescription("e.g. in 2h 30m, or 2026-10-25 18:00 (UTC)").setRequired(true).setMaxLength(40))
        .addStringOption((o) => o.setName("description").setDescription("What it's about").setMaxLength(500))
        .addChannelOption((o) =>
          o.setName("channel").setDescription("Where to announce it (defaults to the sessions channel in /settings)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        )
    )
    .addSubcommand((c) =>
      c.setName("cancel").setDescription("Cancel a session").addStringOption((o) => o.setName("code").setDescription("Session ID from the card, e.g. a3f9c1").setRequired(true).setMaxLength(12))
    )
    .addSubcommand((c) => c.setName("list").setDescription("Show upcoming sessions")),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const sub = interaction.options.getSubcommand();
    if (sub === "list") return list(interaction);

    if (sub === "create") {
      if (!canHost(interaction.member)) return respond(interaction, "error", "You don't have permission to create sessions.");
      return create(interaction);
    }
    return cancel(interaction);
  },
};

async function create(interaction) {
  const { guild, options } = interaction;

  const when = parseWhen(options.getString("when", true));
  if (when.error) return respond(interaction, "error", when.error);

  const configured = section("sessions").channelId;
  const channel =
    options.getChannel("channel") ??
    (configured ? await guild.channels.fetch(configured).catch(() => null) : null) ??
    interaction.channel;

  if (!channel?.isSendable()) return respond(interaction, "error", "I can't send messages in that channel.");

  const perms = channel.permissionsFor?.(guild.members.me);
  if (perms && !perms.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
    return respond(interaction, "error", `I can't view or send messages in ${channel}.`);
  }

  // Short random IDs can collide, so retry on a duplicate instead of failing
  let session;
  for (let attempt = 0; attempt < 5 && !session; attempt++) {
    try {
      session = await Session.create({
        guildId: guild.id,
        code: crypto.randomBytes(3).toString("hex"),
        title: options.getString("title", true),
        description: options.getString("description") ?? "",
        hostId: interaction.user.id,
        channelId: channel.id,
        startsAt: new Date(when.ms),
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
  if (!session) return respond(interaction, "error", "Couldn't create the session. Please try again.");

  try {
    const message = await channel.send({ components: [sessionCard(session)], flags: V2, allowedMentions: { parse: [] } });
    session.messageId = message.id;
    await Session.updateOne({ _id: session._id }, { messageId: message.id });

    return respond(interaction, "success", `Session **${session.title}** scheduled for <t:${unix(session.startsAt)}:F>. [Jump to it](${message.url})`);
  } catch (error) {
    console.error("[SESSION] Failed to post:", error.message);
    await Session.deleteOne({ _id: session._id }).catch(() => {});
    return respond(interaction, "error", `I couldn't post in ${channel}. Check my permissions.`);
  }
}

async function cancel(interaction) {
  const code = interaction.options.getString("code", true).trim().toLowerCase();
  const session = await Session.findOne({ guildId: interaction.guildId, code, status: "scheduled" });
  if (!session) return respond(interaction, "error", "I couldn't find an upcoming session with that ID.");

  // The host can cancel their own session, managers can cancel any
  const isManager = interaction.member.permissions.has(PermissionFlagsBits.ManageGuild);
  if (session.hostId !== interaction.user.id && !isManager) {
    return respond(interaction, "error", "Only the host or someone with Manage Server can cancel this session.");
  }

  const cancelled = await Session.findOneAndUpdate({ _id: session._id, status: "scheduled" }, { status: "cancelled" }, { new: true });
  if (!cancelled) return respond(interaction, "warn", "That session already started or was cancelled.");

  const channel = await interaction.client.channels.fetch(cancelled.channelId).catch(() => null);
  const message = cancelled.messageId ? await channel?.messages?.fetch(cancelled.messageId).catch(() => null) : null;
  await message?.edit({ components: [sessionCard(cancelled)], flags: V2, allowedMentions: { parse: [] } }).catch(() => {});

  // Tell the people who said they were coming
  const attendees = [...new Set([...cancelled.going, ...cancelled.maybe])];
  if (attendees.length) {
    await channel
      ?.send({
        components: [notice("warn", `**${cancelled.title}** was cancelled. ${attendees.map((id) => `<@${id}>`).join(" ")}`)],
        flags: V2,
        allowedMentions: { users: attendees.slice(0, 100) },
      })
      .catch(() => {});
  }

  return respond(interaction, "success", `Session **${cancelled.title}** was cancelled.`);
}

async function list(interaction) {
  const upcoming = await Session.find({ guildId: interaction.guildId, status: "scheduled" }).sort({ startsAt: 1 }).limit(10);
  if (!upcoming.length) return respond(interaction, "info", "No upcoming sessions.");

  const lines = upcoming.map((s) => `\`${s.code}\` · **${s.title}** · <t:${unix(s.startsAt)}:R> · ✅ ${s.going.length}`);
  return respond(interaction, "info", `**Upcoming sessions**\n${lines.join("\n")}`);
}
