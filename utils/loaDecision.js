// utils/loaDecision.js
const { PermissionFlagsBits } = require("discord.js");

const { section } = require("./settings");
const { PENDING, resultCard } = require("./loaUi");
const { COLORS, respond, notice, V2, EPHEMERAL_V2 } = require("./ui");

// Stops a double click from deciding the same request twice
const processing = new Set();

const canReview = (member) => {
  const roles = section("loa").reviewRoleIds ?? [];
  if (roles.length) return roles.some((id) => member?.roles?.cache?.has(id));
  return member?.permissions?.has(PermissionFlagsBits.ManageGuild); // fallback if no roles are configured
};

async function decideLoa(interaction, approved) {
  const userId = interaction.customId.split(":")[1];

  if (!/^\d{17,20}$/.test(userId ?? "")) {
    return respond(interaction, "error", "This is an old-style LOA request. Please resolve it manually and ask the user to submit a new one.");
  }
  if (!canReview(interaction.member)) {
    return respond(interaction, "error", "You don't have permission to review LOA requests.");
  }
  if (userId === interaction.user.id) {
    return respond(interaction, "error", "You can't review your own LOA request.");
  }

  const messageId = interaction.message.id;
  if (processing.has(messageId)) return interaction.deferUpdate().catch(() => {});
  processing.add(messageId);

  try {
    const original = interaction.message.components[0]?.toJSON?.();
    if (!original) return respond(interaction, "error", "LOA information could not be found.");

    const verdict = approved ? "✅ Approved" : "❌ Declined";

    // Edit the existing card instead of rebuilding it: swap the status, recolor, drop the buttons
    const updated = {
      ...original,
      accent_color: approved ? COLORS.success : COLORS.error,
      components: [
        ...original.components
          .filter((c) => c.type !== 1) // type 1 = action row
          .map((c) => (c.type === 10 ? { ...c, content: c.content.replace(PENDING, verdict) } : c)),
        {
          type: 10,
          content: `-# ${approved ? "Approved" : "Declined"} by ${interaction.user} · <t:${Math.floor(Date.now() / 1000)}:R>`,
        },
      ],
    };

    await interaction.update({ components: [updated], flags: V2, allowedMentions: { parse: [] } });

    // DM the requester; tell the reviewer privately if that fails
    const user = await interaction.client.users.fetch(userId).catch(() => null);
    const sent = user
      ? await user
          .send({ components: [resultCard(approved, interaction.guild.name, interaction.user.id)], flags: V2 })
          .then(() => true, () => false)
      : false;

    if (!sent) {
      await interaction
        .followUp({ components: [notice("warn", "The request was updated, but I couldn't DM the requester (their DMs are closed).")], flags: EPHEMERAL_V2 })
        .catch(() => {});
    }
  } catch (error) {
    console.error(`LOA ${approved ? "approve" : "decline"} error:`, error);
    if (!interaction.replied && !interaction.deferred) {
      await respond(interaction, "error", "Something went wrong while processing this LOA.").catch(() => {});
    }
  } finally {
    processing.delete(messageId);
  }
}

module.exports = { decideLoa };