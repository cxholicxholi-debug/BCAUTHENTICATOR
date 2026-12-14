// discord.js v14.19+ (Components V2)
const {
  ContainerBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");

const verifiedUsers = require("../schemas/verifiedUsers");
const { lookupRobloxUser } = require("./gamebanSystem");
const { getRestriction, getBanState } = require("./robloxRestrictions");
const { isGameStaff } = require("./guards");
const { COLORS, text, divider, respond, V2 } = require("./ui");

const cache = new Map(); // robloxId -> { at, profile }
const CACHE_MS = 5 * 60_000;
const NEW_ACCOUNT_DAYS = 30;

const unix = (date) => Math.floor(new Date(date).getTime() / 1000);

/** Public Roblox profile data plus the avatar headshot. Returns null when the user doesn't exist. */
async function getProfile(robloxId) {
  const hit = cache.get(String(robloxId));
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.profile;

  const opts = { signal: AbortSignal.timeout(10_000) };
  const [userRes, thumbRes] = await Promise.all([
    fetch(`https://users.roblox.com/v1/users/${robloxId}`, opts),
    fetch(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${robloxId}&size=150x150&format=Png`, opts).catch(() => null),
  ]);

  if (userRes.status === 404 || userRes.status === 400) return null;
  if (!userRes.ok) throw new Error(`Roblox responded ${userRes.status}`);

  const user = await userRes.json();
  const thumb = thumbRes?.ok ? (await thumbRes.json().catch(() => null))?.data?.[0] : null;

  const profile = {
    id: String(user.id),
    name: user.name,
    displayName: user.displayName,
    created: user.created,
    description: user.description || "",
    avatarUrl: thumb?.state === "Completed" ? thumb.imageUrl : null,
  };

  cache.set(String(robloxId), { at: Date.now(), profile });
  return profile;
}

function profileCard(profile, { discordUser, ban } = {}) {
  const ageDays = Math.floor((Date.now() - new Date(profile.created).getTime()) / 86_400_000);

  const lines = [
    `## ${profile.displayName === profile.name ? profile.name : `${profile.displayName} (@${profile.name})`}`,
    `**Roblox ID** \`${profile.id}\``,
    `**Account created** <t:${unix(profile.created)}:D> (<t:${unix(profile.created)}:R>)`,
  ];
  if (discordUser) lines.push(`**Discord** ${discordUser}`);
  if (ageDays < NEW_ACCOUNT_DAYS) lines.push(`⚠️ **New account**, only ${ageDays} day(s) old`);
  if (ban) {
    lines.push(
      {
        banned: `**Game ban** 🔴 Banned${ban.expiresAt ? ` until <t:${unix(ban.expiresAt)}:f>` : " (permanent)"}`,
        expired: "**Game ban** ⚪ Expired",
        none: "**Game ban** 🟢 None",
      }[ban.state]
    );
  }
  if (profile.description) lines.push("", `>>> ${profile.description.replace(/\n{2,}/g, "\n").slice(0, 300)}`);

  const info = text(lines.join("\n"));
  const card = new ContainerBuilder().setAccentColor(ban?.state === "banned" ? COLORS.error : COLORS.brand);

  if (profile.avatarUrl) {
    card.addSectionComponents(new SectionBuilder().addTextDisplayComponents(info).setThumbnailAccessory(new ThumbnailBuilder().setURL(profile.avatarUrl)));
  } else {
    card.addTextDisplayComponents(info);
  }

  return card
    .addSeparatorComponents(divider())
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setLabel("Open profile").setStyle(ButtonStyle.Link).setURL(`https://www.roblox.com/users/${profile.id}/profile`)
      )
    );
}

/**
 * Shared by /roblox-info and the "Roblox profile" right-click menu.
 * Pass a Discord user (looked up through the verification link) or a typed Roblox username.
 */
async function runProfile(interaction, { discordUser = null, username = null }) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    let robloxId;
    if (discordUser) {
      const link = await verifiedUsers.findOne({ Guild: interaction.guildId, User: discordUser.id });
      if (!link) return respond(interaction, "error", `${discordUser} isn't verified, so I don't know their Roblox account.`);
      robloxId = link.RobloxId;
    } else {
      const found = await lookupRobloxUser(username).catch(() => null);
      if (!found?.id) return respond(interaction, "error", `I couldn't find the Roblox user **${username}**.`);
      robloxId = found.id;
    }

    const profile = await getProfile(robloxId);
    if (!profile) return respond(interaction, "error", "That Roblox account doesn't exist anymore.");

    // Ban status is staff-only, so regular members can't check whether someone is banned
    let ban = null;
    if (isGameStaff(interaction.member)) {
      ban = await getRestriction(robloxId).then(getBanState, () => null);
    }

    // For a typed username, also show which Discord member is linked to it (staff only)
    let linked = discordUser;
    if (!linked && isGameStaff(interaction.member)) {
      const link = await verifiedUsers.findOne({ Guild: interaction.guildId, RobloxId: Number(robloxId) }).catch(() => null);
      if (link) linked = { toString: () => `<@${link.User}>` };
    }

    return interaction.editReply({
      components: [profileCard(profile, { discordUser: linked, ban })],
      flags: V2,
      allowedMentions: { parse: [] },
    });
  } catch (error) {
    console.error("[ROBLOX-INFO] Failed:", error.message);
    return respond(interaction, "error", "I couldn't reach Roblox. Please try again in a moment.");
  }
}

module.exports = { getProfile, profileCard, runProfile };
