const {
  ContainerBuilder,
  SectionBuilder,
  ThumbnailBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  SeparatorSpacingSize,
} = require("discord.js");

const { COLORS, V2, EPHEMERAL_V2, text, divider } = require("./ui");
const roblox = require("./roblox");

const profileUrl = (id) => `https://www.roblox.com/users/${id}/profile`;
const ts = (date, style = "R") => `<t:${Math.floor(new Date(date).getTime() / 1000)}:${style}>`;
const roleList = (ids) => (ids.length ? ids.map((id) => `<@&${id}>`).join(" ") : "None");

const btn = (id, label, style, emoji) => {
  const b = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
  if (emoji) b.setEmoji(emoji);
  return b;
};

/** Text on the left, Roblox avatar on the right (falls back to plain text without one). */
function header(card, lines, avatar) {
  if (avatar) {
    card.addSectionComponents(
      new SectionBuilder()
        .addTextDisplayComponents(...lines.map(text))
        .setThumbnailAccessory(new ThumbnailBuilder().setURL(avatar))
    );
  } else {
    card.addTextDisplayComponents(...lines.map(text));
  }
  return card;
}

/** Reply if fresh, edit if deferred. Any number of containers, always V2. */
function present(interaction, ...containers) {
  if (interaction.deferred || interaction.replied) {
    return interaction.editReply({ components: containers, flags: V2 });
  }
  return interaction.reply({ components: containers, flags: EPHEMERAL_V2 });
}

/* ---------- modal ---------- */

function usernameModal() {
  const input = new TextInputBuilder()
    .setCustomId("roblox_username")
    .setLabel("Roblox Username")
    .setPlaceholder("e.g. Builderman")
    .setStyle(TextInputStyle.Short)
    .setMinLength(3)
    .setMaxLength(20)
    .setRequired(true);

  return new ModalBuilder()
    .setCustomId("verify_modal")
    .setTitle("Roblox Verification")
    .addComponents(new ActionRowBuilder().addComponents(input));
}

/* ---------- public panel ---------- */

function verifyPanel(config) {
  const reqs = [];
  if (config.MinAccountAgeDays > 0) reqs.push(`Roblox account at least **${config.MinAccountAgeDays} days** old`);
  if (config.GroupId && config.GroupRequired) {
    reqs.push(`Member of **[${config.GroupName ?? "our Roblox group"}](https://www.roblox.com/groups/${config.GroupId})**`);
  }

  const card = new ContainerBuilder()
    .setAccentColor(COLORS.brand)
    .addTextDisplayComponents(
      text("## 🎮 Roblox Verification"),
      text("Link your Roblox account to unlock the rest of the server.")
    )
    .addSeparatorComponents(divider(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(
      text(
        [
          "**How it works**",
          "1. Press **Verify**",
          "2. Sign in with Roblox on the page that opens and approve",
          "3. That's it, your roles are given automatically",
        ].join("\n")
      )
    );

  if (reqs.length) {
    card.addTextDisplayComponents(text(["**Requirements**", ...reqs.map((r) => `- ${r}`)].join("\n")));
  }

  return card
    .addSeparatorComponents(divider())
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        btn("verify", "Verify", ButtonStyle.Primary, "✅"),
        btn("verify_update", "Update my roles", ButtonStyle.Secondary, "🔄")
      )
    )
    .addTextDisplayComponents(text("-# Already verified? Use Update my roles after a rank or username change."));
}

/* ---------- member flow ---------- */

/** Shown after pressing Verify: a button that opens Roblox's own login page. */
function linkStep({ url, expiresAt }) {
  return new ContainerBuilder()
    .setAccentColor(COLORS.brand)
    .addTextDisplayComponents(
      text("## Sign in with Roblox"),
      text("Press the button, log in to Roblox and approve. Roblox only tells us **which account is yours**. We never see your password.")
    )
    .addSeparatorComponents(divider())
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setLabel("Sign in with Roblox").setStyle(ButtonStyle.Link).setURL(url).setEmoji("🔐"),
        btn("verify_cancel", "Cancel", ButtonStyle.Danger)
      )
    )
    .addTextDisplayComponents(text(`-# This link is only for you and expires ${ts(expiresAt)}. Don't share it.`));
}

// Old bio-code step. Roblox stopped letting bots read bios, so nothing opens this any more.
function codeStep({ profile, avatar, code, expiresAt, maxAttempts }) {
  const card = new ContainerBuilder().setAccentColor(COLORS.warn);

  header(
    card,
    [
      "## Step 2 — Prove it's you",
      `Found **[${profile.name}](${profileUrl(profile.id)})**. Paste these four words anywhere in your Roblox **bio**:`,
    ],
    avatar
  );

  return card
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text(`\`\`\`\n${code}\n\`\`\``))
    .addSeparatorComponents(divider())
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        btn("check_verify", "Check my bio", ButtonStyle.Success, "🔍"),
        btn("verify_switch", "Wrong account?", ButtonStyle.Secondary, "🔁"),
        btn("verify_cancel", "Cancel", ButtonStyle.Danger)
      )
    )
    .addTextDisplayComponents(
      text(`-# Expires ${ts(expiresAt)} · ${maxAttempts} checks allowed · Bio changes can take a few seconds to show`)
    );
}

function problemsCard(problems) {
  return new ContainerBuilder()
    .setAccentColor(COLORS.error)
    .addTextDisplayComponents(
      text("## ❌ You can't verify yet"),
      text(problems.map((p) => `- ${p}`).join("\n"))
    );
}

function successCard({ profile, avatar, config, result }) {
  const given = [...new Set([config.Role, ...result.roles.added])];
  const notes = [];

  if (!result.nicknameSet) notes.push("I couldn't change your nickname (it may be above my role).");
  if (result.roles.failed.length) notes.push(`I couldn't manage: ${roleList(result.roles.failed)}. Tell a staff member.`);

  const card = new ContainerBuilder().setAccentColor(COLORS.success);

  header(
    card,
    [
      "## ✅ You're verified!",
      `Linked as **[${profile.name}](${profileUrl(profile.id)})**.`,
      `**Roles** ${roleList(given)}`,
    ],
    avatar
  );

  card.addSeparatorComponents(divider());
  if (notes.length) card.addTextDisplayComponents(text(notes.map((n) => `⚠️ ${n}`).join("\n")));

  return card;
}

function syncCard({ result, avatar }) {
  const { profile } = result;
  const lines = [`**Roblox** [${profile.name}](${profileUrl(profile.id)})`];

  if (result.usernameChanged) {
    lines.push(`**Username changed** ${result.usernameChanged.from} → ${result.usernameChanged.to}`);
  }
  if (result.nickname) lines.push(`**Nickname** ${result.nickname}`);
  lines.push(`**Roles added** ${roleList(result.roles.added)}`);
  lines.push(`**Roles removed** ${roleList(result.roles.removed)}`);
  if (result.roles.failed.length) lines.push(`⚠️ Couldn't manage ${roleList(result.roles.failed)}`);
  if (result.outsideRequiredGroup) lines.push("⚠️ This account is no longer in the required Roblox group.");

  const card = new ContainerBuilder().setAccentColor(COLORS.info);
  header(card, ["## 🔄 Roles updated", lines.join("\n")], avatar);
  return card;
}

/* ---------- staff ---------- */

function configCard(config, binds = []) {
  const on = (v) => (v ? "On" : "Off");
  const range = (b) => (b.min === b.max ? `${b.min}` : `${b.min}-${b.max}`);
  const mapping = binds.length
    ? binds
        .slice(0, 15)
        .map((b) => `\`${b.groupId}\` rank **${range(b)}** → ${b.roleIds.map((id) => `<@&${id}>`).join(" ") || "no roles"}`)
        .join("\n") + (binds.length > 15 ? `\n-# +${binds.length - 15} more` : "")
    : "None";

  return new ContainerBuilder()
    .setAccentColor(COLORS.info)
    .addTextDisplayComponents(text("## ⚙️ Verification settings"))
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(
      text(
        [
          `**Status** ${config.Enabled ? "🟢 Enabled" : "🔴 Paused"}`,
          `**Channel** <#${config.Channel}>`,
          `**Verified role** <@&${config.Role}>`,
          `**Unverified role** ${config.UnverifiedRole ? `<@&${config.UnverifiedRole}>` : "None"}`,
          `**Logs** <#${config.Logs}>`,
        ].join("\n")
      ),
      text(
        [
          `**Nickname template** \`${config.NicknameTemplate}\``,
          `**Nickname with no rank** \`${config.NicknameNoRank ?? "{roblox}"}\` · **Rank group** ${config.NicknameGroupId ?? config.GroupId ?? "first bind"}`,
          `**Minimum account age** ${config.MinAccountAgeDays ? `${config.MinAccountAgeDays} days` : "None"}`,
          `**Auto-restore on rejoin** ${on(config.AutoRestore)}`,
          `**Code lifetime** ${config.CodeTtlMinutes} min · **Max checks** ${config.MaxAttempts}`,
        ].join("\n")
      )
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(
      text(
        [
          `**Required group** ${config.GroupId ? `[${config.GroupName}](https://www.roblox.com/groups/${config.GroupId}) (\`${config.GroupId}\`)` : "None"}`,
          `**Membership required** ${on(config.GroupRequired)}`,
          `**Group binds**\n${mapping}`,
        ].join("\n")
      )
    );
}

function lookupCard({ record, profile, avatar, blacklisted }) {
  const lines = [
    `**Discord** <@${record.User}> (\`${record.User}\`)`,
    `**Roblox** [${profile?.name ?? record.Username}](${profileUrl(record.RobloxId)}) (\`${record.RobloxId}\`)`,
    `**Method** ${
      { force: `Forced by <@${record.VerifiedBy}>`, oauth: "Sign in with Roblox", bio: "Bio code (old method)" }[record.Method] ?? record.Method
    }`,
    `**Verified** ${ts(record.VerifiedAt)}`,
    `**Last synced** ${ts(record.SyncedAt)}`,
  ];

  if (record.Groups?.length) {
    lines.push(
      `**Group ranks** ${record.Groups.map((g) => `\`${g.GroupId}\`: ${g.RankName ? `${g.RankName} (${g.Rank})` : g.Rank}`).join(" · ")}`
    );
  } else if (record.Rank !== null && record.Rank !== undefined) {
    lines.push(`**Group rank** ${record.Rank}`);
  }

  if (profile) lines.push(`**Roblox account age** ${roblox.accountAgeDays(profile.created)} days`);
  if (profile?.isBanned) lines.push("🚫 **This Roblox account is banned**");
  if (blacklisted) lines.push("⛔ **Blacklisted**");

  const card = new ContainerBuilder().setAccentColor(blacklisted || profile?.isBanned ? COLORS.error : COLORS.info);
  header(card, ["## 🔎 Verification record", lines.join("\n")], avatar);
  return card;
}

function historyCard(userId, entries) {
  const body = entries.length
    ? entries
        .map((e) => {
          const by = e.Actor ? ` by <@${e.Actor}>` : "";
          const detail = e.Detail ? ` · ${String(e.Detail).slice(0, 80)}` : "";
          return `${ts(e.createdAt)} **${e.Action}**${by}${detail}`;
        })
        .join("\n")
    : "No history for this user.";

  return new ContainerBuilder()
    .setAccentColor(COLORS.info)
    .addTextDisplayComponents(text(`## 📜 History for <@${userId}>`), text(body))
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text("-# Showing the last 10 events · History is kept for 180 days"));
}

function blacklistCard(entries) {
  const body = entries.length
    ? entries
        .map((e) => {
          const target =
            e.Type === "discord"
              ? `<@${e.Target}> (\`${e.Target}\`)`
              : `[${e.Label ?? e.Target}](${profileUrl(e.Target)})`;
          return `**${e.Type}** ${target} · ${String(e.Reason).slice(0, 80)} · by <@${e.AddedBy}>`;
        })
        .join("\n")
    : "The blacklist is empty.";

  return new ContainerBuilder()
    .setAccentColor(COLORS.error)
    .addTextDisplayComponents(text("## ⛔ Verification blacklist"), text(body));
}

function statsCard({ verified, forced, pending, blacklisted, last24h, lastWeek }) {
  return new ContainerBuilder()
    .setAccentColor(COLORS.info)
    .addTextDisplayComponents(text("## 📊 Verification stats"))
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(
      text(
        [
          `**Verified members** ${verified} (${forced} forced)`,
          `**Verified in the last 24h** ${last24h}`,
          `**Verified in the last 7d** ${lastWeek}`,
          `**Sessions in progress** ${pending}`,
          `**Blacklist entries** ${blacklisted}`,
        ].join("\n")
      )
    );
}

/* ---------- log ---------- */

function logCard({ title, color = COLORS.success, discordId, robloxId, robloxName, avatar, actorId, extra = [] }) {
  const lines = [
    `**Discord** <@${discordId}> (\`${discordId}\`)`,
    robloxId && `**Roblox** [${robloxName}](${profileUrl(robloxId)}) (\`${robloxId}\`)`,
    actorId && `**By** <@${actorId}>`,
    ...extra,
  ].filter(Boolean);

  const card = new ContainerBuilder().setAccentColor(color);
  header(card, [`### ${title}`, lines.join("\n")], avatar);

  return card.addSeparatorComponents(divider()).addTextDisplayComponents(text(`-# ${ts(Date.now(), "F")}`));
}

/** Best-effort log post. Never throws, never pings anyone. */
async function sendLog(guild, config, container) {
  const channel = await guild.channels.fetch(config.Logs).catch(() => null);
  if (!channel?.isTextBased()) return;

  await channel
    .send({ components: [container], flags: V2, allowedMentions: { parse: [] } })
    .catch(() => {});
}

module.exports = {
  present,
  usernameModal,
  verifyPanel,
  linkStep,
  codeStep,
  problemsCard,
  successCard,
  syncCard,
  configCard,
  lookupCard,
  historyCard,
  blacklistCard,
  statsCard,
  logCard,
  sendLog,
};