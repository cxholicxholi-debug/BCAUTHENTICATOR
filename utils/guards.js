// Shared permission checks and moderation helpers.
const { PermissionFlagsBits, ContainerBuilder } = require("discord.js");

const { section } = require("./settings");
const { COLORS, text, divider, respond, V2 } = require("./ui");

const ROBLOX_NAME = /^[A-Za-z0-9_]{3,20}$/;

const isAdmin = (member) => Boolean(member?.permissions?.has(PermissionFlagsBits.Administrator));

function isGameStaff(member) {
  const roleId = section("gameBan").staffRoleId;
  return isAdmin(member) || Boolean(roleId && member?.roles?.cache?.has(roleId));
}

async function requireGameStaff(interaction) {
  if (isGameStaff(interaction.member)) return true;
  await respond(interaction, "error", "You need the staff role to use this command.");
  return false;
}

/** Why `member` can't act on `target`, or null when it's allowed (self, owner, bot, role order). */
function hierarchyError({ guild, member, target }) {
  if (target.id === member.id) return "You can't do that to yourself.";
  if (target.id === guild.ownerId) return "You can't do that to the server owner.";
  if (target.id === guild.members.me.id) return "I can't do that to myself.";
  if (member.id !== guild.ownerId && target.roles.highest.comparePositionTo(member.roles.highest) >= 0) {
    return "That member's highest role is equal to or above yours.";
  }
  return null;
}

/** " Head over to <#id> to get verified." (or "" when no verify channel is set in /settings). */
function verifyHint() {
  const id = section("gameBan").verifyChannelId;
  return id ? ` Head over to <#${id}> to get verified.` : "";
}

/** A compact card used for both command replies and the moderation log. */
function modCard({ title, color = COLORS.brand, lines = [], reason, footer }) {
  const card = new ContainerBuilder()
    .setAccentColor(color)
    .addTextDisplayComponents(text(`## ${title}`), text(lines.join("\n")));

  if (reason) card.addSeparatorComponents(divider()).addTextDisplayComponents(text(`### Reason\n${String(reason).slice(0, 900)}`));
  if (footer) card.addTextDisplayComponents(text(`-# ${footer}`));
  return card;
}

/** Posts a card to the moderation log channel (Settings > Moderation). Never throws. */
async function sendModLog(client, card) {
  const id = section("moderation").logChannelId;
  if (!id) return false;

  const channel = await client.channels.fetch(id).catch(() => null);
  if (!channel?.isSendable()) return false;

  return channel
    .send({ components: [card], flags: V2, allowedMentions: { parse: [] } })
    .then(() => true, (error) => {
      console.error("[MODLOG] Failed to send:", error.message);
      return false;
    });
}

module.exports = { ROBLOX_NAME, isAdmin, isGameStaff, requireGameStaff, hierarchyError, verifyHint, modCard, sendModLog };
