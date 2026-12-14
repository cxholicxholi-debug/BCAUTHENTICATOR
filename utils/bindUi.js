// discord.js v14.19+ (Components V2)
const {
  ContainerBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require("discord.js");

const bindSchema = require("../schemas/groupBinds");
const { COLORS, text, divider } = require("./ui");

const groupCache = new Map(); // groupId -> { name, at }
const CACHE_MS = 10 * 60_000;

/**
 * Looks up a Roblox group. Returns { name } when it exists and null when it doesn't.
 * Throws if Roblox can't be reached, so callers never mistake an outage for a missing group.
 */
async function getGroup(groupId) {
  const hit = groupCache.get(groupId);
  if (hit && Date.now() - hit.at < CACHE_MS) return { name: hit.name };

  const res = await fetch(`https://groups.roblox.com/v1/groups/${groupId}`, { signal: AbortSignal.timeout(10_000) });
  if (res.status === 400 || res.status === 404) return null;
  if (!res.ok) throw new Error(`Roblox responded ${res.status}`);

  const data = await res.json();
  if (!data?.name) return null;

  groupCache.set(groupId, { name: data.name, at: Date.now() });
  return { name: data.name };
}

/** A name for display only. Falls back to the ID instead of failing. */
async function groupLabel(groupId) {
  try {
    return (await getGroup(groupId))?.name ?? `Group ${groupId}`;
  } catch {
    return `Group ${groupId}`;
  }
}

const rangeLabel = (b) => (b.MinRank === b.MaxRank ? `${b.MinRank}` : `${b.MinRank}-${b.MaxRank}`);

/** One page = one Roblox group. Returns null when the server has no binds at all. */
async function bindViewCard(guildId, page = 0) {
  const data = await bindSchema.findOne({ Guild: guildId });
  const grouped = new Map();
  for (const bind of data?.Binds ?? []) {
    if (!bind.GroupId) continue;
    if (!grouped.has(bind.GroupId)) grouped.set(bind.GroupId, []);
    grouped.get(bind.GroupId).push(bind);
  }
  if (!grouped.size) return null;

  const groupIds = [...grouped.keys()];
  const index = ((page % groupIds.length) + groupIds.length) % groupIds.length;
  const binds = grouped.get(groupIds[index]).sort((a, b) => a.MinRank - b.MinRank);

  const card = new ContainerBuilder()
    .setAccentColor(COLORS.brand)
    .addTextDisplayComponents(
      text(`## 📊 Binds for ${await groupLabel(groupIds[index])}`),
      text(binds.map((b) => `**${rangeLabel(b)}** → ${b.RoleIds.map((r) => `<@&${r}>`).join(" ") || "None"}`).join("\n"))
    );

  if (groupIds.length > 1) {
    card
      .addSeparatorComponents(divider())
      .addActionRowComponents(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`bind_ui:page:${index - 1}`).setLabel("Prev").setEmoji("⬅️").setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId(`bind_ui:page:${index + 1}`).setLabel("Next").setEmoji("➡️").setStyle(ButtonStyle.Primary)
        )
      )
      .addTextDisplayComponents(text(`-# Group ${index + 1}/${groupIds.length}`));
  }

  return card;
}

function clearConfirmCard(count) {
  return new ContainerBuilder()
    .setAccentColor(COLORS.warn)
    .addTextDisplayComponents(
      text("## ⚠️ Clear all binds?"),
      text(`This removes all **${count}** Roblox rank binds for this server. Members keep the roles they have now, but \`/update\` will stop managing them.`)
    )
    .addSeparatorComponents(divider())
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("bind_ui:clearok").setLabel("Clear all binds").setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId("bind_ui:clearcancel").setLabel("Cancel").setStyle(ButtonStyle.Secondary)
      )
    );
}

module.exports = { getGroup, groupLabel, rangeLabel, bindViewCard, clearConfirmCard };
