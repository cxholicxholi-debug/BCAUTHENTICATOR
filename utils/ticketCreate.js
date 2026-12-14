const { ChannelType, PermissionFlagsBits: P, MessageFlags } = require("discord.js");

const Ticket = require("../schemas/Ticket");
const cooldowns = require("./cooldowns");
const { getType } = require("./ticketConfig");
const { respond, V2 } = require("./ui");
const { ticketCard } = require("./ticketUI");

function describeError(err) {
  switch (err?.code) {
    case 50013:
      return "I'm missing permissions to create channels in that category. Ask an admin to check my permissions.";
    case 30013:
      return "That ticket category is full. Ask staff to clear out some old tickets.";
    case 10003:
    case 50035:
      return "The ticket category for this option is misconfigured. Ask an admin to check the category ID.";
    default:
      return "Failed to create your ticket. Please try again shortly.";
  }
}

async function openTicket(interaction, typeKey) {
  const { guild, user } = interaction;

  // Channel creation can exceed Discord's 3s window
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const type = getType(typeKey, guild.id);
  if (!type) return respond(interaction, "warn", "That ticket option no longer exists. Ask staff to update the ticket panel.");

  const cooldownKey = `ticket:${guild.id}:${user.id}`;
  if (cooldowns.has(cooldownKey)) {
    return respond(interaction, "warn", "Slow down, you're creating tickets too fast.");
  }
  cooldowns.add(cooldownKey, 5000);

  // One open ticket per type
  const existing = await Ticket.findOne({ guildId: guild.id, userID: user.id, type: type.key, status: "open" });
  if (existing) {
    const stillThere = await guild.channels.fetch(existing.channelID).catch(() => null);
    if (stillThere) {
      return respond(interaction, "warn", `You already have an open **${type.label}** ticket: ${stillThere}`);
    }
    // Channel was deleted by hand, so clean up the stale record
    existing.status = "closed";
    existing.closedAt = new Date();
    await existing.save();
  }

  const safeName =
    user.username.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 20) || user.id;

  let channel;
  try {
    channel = await guild.channels.create({
      name: `${type.prefix}-${safeName}`,
      type: ChannelType.GuildText,
      parent: type.categoryId,
      topic: `${type.label} ticket for ${user.username} (${user.id})`,
      permissionOverwrites: [
        { id: guild.id, deny: [P.ViewChannel] },
        {
          id: type.roleId,
          allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles],
        },
        {
          id: user.id,
          allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks],
        },
        {
          id: guild.members.me.id,
          allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageChannels],
        },
      ],
    });

    const ticket = await Ticket.create({
      guildId: guild.id,
      ticketID: channel.id,
      userID: user.id,
      type: type.key,
      channelID: channel.id,
    });

    const message = await channel.send({
      components: [ticketCard({ type, userId: user.id, createdAt: ticket.createdAt })],
      flags: V2,
      allowedMentions: { users: [user.id], roles: [type.roleId] },
    });

    ticket.messageID = message.id;
    await ticket.save();

    return respond(interaction, "success", `Your **${type.label}** ticket is ready: ${channel}`);
  } catch (err) {
    // Roll back so we never leave an orphan channel or DB row
    if (channel) {
      await Ticket.deleteOne({ channelID: channel.id }).catch(() => {});
      await channel.delete("Ticket creation failed").catch(() => {});
    }

    if (err?.code === 11000) {
      return respond(interaction, "warn", "You already have an open ticket of this type.");
    }

    console.error(`Error creating ${type.label} ticket:`, err);
    return respond(interaction, "error", describeError(err));
  }
}

module.exports = { openTicket };