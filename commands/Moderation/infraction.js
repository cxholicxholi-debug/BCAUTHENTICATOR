// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  InteractionContextType,
  MessageFlags,
} = require("discord.js");

const Infraction = require("../../schemas/infractions");
const ui = require("../../utils/infractionUi");
const { hierarchyError } = require("../../utils/guards");
const { COLORS, respond, text, V2 } = require("../../utils/ui");
const { ContainerBuilder } = require("discord.js");

const CHOICES = Object.entries(ui.TYPES).map(([value, t]) => ({ name: `${t.emoji} ${t.label}`, value }));

module.exports = {
  data: new SlashCommandBuilder()
    .setName("infraction")
    .setDescription("Staff infractions: warnings, strikes, suspensions, demotions and notes")
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((c) =>
      c
        .setName("issue")
        .setDescription("Issue an infraction to a staff member")
        .addUserOption((o) => o.setName("user").setDescription("The staff member").setRequired(true))
        .addStringOption((o) => o.setName("type").setDescription("Type of infraction").setRequired(true).addChoices(...CHOICES))
        .addStringOption((o) => o.setName("reason").setDescription("What happened").setRequired(true).setMaxLength(500))
        .addStringOption((o) => o.setName("proof").setDescription("Link to proof (optional)").setMaxLength(300))
    )
    .addSubcommand((c) =>
      c
        .setName("list")
        .setDescription("Show a staff member's record (leave empty for your own)")
        .addUserOption((o) => o.setName("user").setDescription("The staff member"))
    )
    .addSubcommand((c) =>
      c
        .setName("view")
        .setDescription("Show one case in detail")
        .addIntegerOption((o) => o.setName("case").setDescription("Case number").setMinValue(1).setRequired(true))
    )
    .addSubcommand((c) =>
      c
        .setName("remove")
        .setDescription("Remove an infraction (it stays on file but stops counting)")
        .addIntegerOption((o) => o.setName("case").setDescription("Case number").setMinValue(1).setRequired(true))
        .addStringOption((o) => o.setName("reason").setDescription("Why it's being removed").setMaxLength(200))
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    if (sub === "issue") return issue(interaction);
    if (sub === "list") return list(interaction);
    if (sub === "view") return view(interaction);
    return remove(interaction);
  },
};

const noPermission = (interaction) => respond(interaction, "error", "You don't have permission to manage infractions.");

async function issue(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  if (!ui.canManage(interaction.member)) return noPermission(interaction);

  const { guild, options } = interaction;
  const user = options.getUser("user", true);
  const type = options.getString("type", true);
  const reason = options.getString("reason", true);
  const proof = options.getString("proof");

  if (user.bot) return respond(interaction, "error", "You can't issue an infraction to a bot.");

  const member = await guild.members.fetch(user.id).catch(() => null);
  if (!member) return respond(interaction, "error", "That user isn't in this server.");

  // Notes are harmless, everything else follows role order so staff can't discipline their superiors
  const problem = hierarchyError({ guild, member: interaction.member, target: member });
  if (problem && type !== "note") return respond(interaction, "error", problem);

  const doc = await Infraction.create({
    guildId: guild.id,
    caseId: await Infraction.nextCaseId(guild.id),
    userId: user.id,
    type,
    reason,
    proof: proof || null,
    issuedBy: interaction.user.id,
  });

  await interaction.editReply({ components: [ui.caseCard(doc)], flags: V2, allowedMentions: { parse: [] } });

  // Let them know (best effort). Private notes aren't sent.
  if (type !== "note") {
    await user.send({ components: [ui.dmCard(doc, guild.name)], flags: V2 }).catch(() => {});
  }

  await ui.sendLog(interaction.client, ui.caseCard(doc));

  // Escalation: tell management when someone reaches the strike limit
  if (type === "strike") {
    const strikes = await ui.activeStrikes(guild.id, user.id);
    if (strikes >= ui.strikeLimit()) {
      await ui.sendLog(
        interaction.client,
        new ContainerBuilder()
          .setAccentColor(COLORS.error)
          .addTextDisplayComponents(
            text("## 🚨 Strike limit reached"),
            text(`${user} now has **${strikes}** active strikes (limit ${ui.strikeLimit()}). This needs a management decision.`)
          ),
        { pingRole: true }
      );
    }
  }
}

async function list(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const target = interaction.options.getUser("user") ?? interaction.user;

  // Anyone can see their own record, only managers can see other people's
  if (target.id !== interaction.user.id && !ui.canManage(interaction.member)) return noPermission(interaction);

  return interaction.editReply({ components: [await ui.recordCard(interaction.guildId, target)], flags: V2, allowedMentions: { parse: [] } });
}

async function view(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  const doc = await Infraction.findOne({ guildId: interaction.guildId, caseId: interaction.options.getInteger("case", true) });
  if (!doc) return respond(interaction, "error", "I couldn't find that case.");

  if (doc.userId !== interaction.user.id && !ui.canManage(interaction.member)) return noPermission(interaction);

  return interaction.editReply({ components: [ui.caseCard(doc)], flags: V2, allowedMentions: { parse: [] } });
}

async function remove(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  if (!ui.canManage(interaction.member)) return noPermission(interaction);

  const caseId = interaction.options.getInteger("case", true);

  const doc = await Infraction.findOneAndUpdate(
    { guildId: interaction.guildId, caseId, active: true },
    { $set: { active: false, removedBy: interaction.user.id, removedAt: new Date(), removeReason: interaction.options.getString("reason") } },
    { new: true }
  );
  if (!doc) return respond(interaction, "error", "That case doesn't exist or was already removed.");

  await interaction.editReply({ components: [ui.caseCard(doc)], flags: V2, allowedMentions: { parse: [] } });
  await ui.sendLog(interaction.client, ui.caseCard(doc));
}
