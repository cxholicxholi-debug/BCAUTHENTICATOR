// discord.js v14.19+ (Components V2)
const {
  SlashCommandBuilder,
  InteractionContextType,
  ContainerBuilder,
  SectionBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  Collection,
  Colors,
  time,
  TimestampStyles,
} = require("discord.js");

const { section } = require("../../utils/settings");

// userId -> timestamp of the last successful SSU
const cooldowns = new Collection();

const ephemeral = (content) => ({ content, flags: MessageFlags.Ephemeral });

module.exports = {
  data: new SlashCommandBuilder()
    .setName("ssu")
    .setDescription("Start an SSU")
    .setContexts(InteractionContextType.Guild),

  async execute(interaction) {
    const cfg = section("ssu");
    const cooldownMs = (cfg.cooldownHours ?? 2) * 60 * 60 * 1000;

    if (!cfg.allowedRoleId || !cfg.channelId || !cfg.gameUrl) {
      return interaction.reply(ephemeral("❌ SSU isn't configured yet. An administrator can set it up with /settings."));
    }

    // Role check
    if (!interaction.member.roles.cache.has(cfg.allowedRoleId)) {
      return interaction.reply(ephemeral("❌ You cannot use this command."));
    }

    // Cooldown: Discord renders the timestamp in each user's own timezone, live-updating
    const now = Date.now();
    const expiresAt = (cooldowns.get(interaction.user.id) ?? 0) + cooldownMs;

    if (cooldownMs && now < expiresAt) {
      const when = time(Math.ceil(expiresAt / 1000), TimestampStyles.RelativeTime);
      return interaction.reply(ephemeral(`⏳ You can start another SSU ${when}.`));
    }

    // fetch() falls back to the API if the channel isn't cached
    const channel = await interaction.guild.channels.fetch(cfg.channelId).catch(() => null);

    if (!channel?.isSendable()) {
      return interaction.reply(ephemeral("❌ SSU channel not found, or I can't send messages there."));
    }

    // Components V2 layout: a card with the info on the left and a join button on the right
    const container = new ContainerBuilder()
      .setAccentColor(Colors.Blue)
      .addTextDisplayComponents(new TextDisplayBuilder().setContent("# 🚓 Server Start Up (SSU)"))
      .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
      .addSectionComponents(
        new SectionBuilder()
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
              "A new SSU has been started!\n\n" +
                "📌 Join now and start roleplaying!\n" +
                "👮 Follow all rules and enjoy your patrol."
            )
          )
          .setButtonAccessory(
            new ButtonBuilder().setLabel("Join Game").setEmoji("🎮").setStyle(ButtonStyle.Link).setURL(cfg.gameUrl)
          )
      )
      .addSeparatorComponents(new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small))
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `-# Started by ${interaction.user} • ${time(Math.floor(now / 1000), TimestampStyles.ShortDateTime)}`
        )
      );

    try {
      await channel.send({
        // V2 messages can't use `content` or embeds, so the ping is its own text component
        components: [new TextDisplayBuilder().setContent("@here"), container],
        flags: MessageFlags.IsComponentsV2,
        // Only @everyone/@here can ping, nothing else in the message can
        allowedMentions: { parse: ["everyone"] },
      });
    } catch (error) {
      console.error("[SSU] Failed to send announcement:", error);
      return interaction.reply(ephemeral("❌ I couldn't post the SSU. Check my permissions in that channel."));
    }

    // Only start the cooldown once the SSU actually posted
    cooldowns.set(interaction.user.id, now);

    await interaction.reply(ephemeral(`✅ SSU started in ${channel}.`));
  },
};
