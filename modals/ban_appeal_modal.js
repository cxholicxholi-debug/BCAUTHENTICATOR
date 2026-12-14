// modals/ban_appeal_modal.js
const { MessageFlags } = require("discord.js");

const { section } = require("../utils/settings");
const BanAppeal = require("../schemas/banappeals");
const { lookupRobloxUser } = require("../utils/gamebanSystem");
const { getRestriction, getBanState } = require("../utils/robloxRestrictions");
const { cfg, readAppealAnswers, USERNAME, DRAFT_TTL_MS } = require("../utils/banAppeals");
const { reviewCard } = require("../utils/banAppealUi");
const { respond, V2 } = require("../utils/ui");

module.exports = {
  customID: "ban_appeal_modal",

  async execute(interaction) {
    // Roblox lookups can exceed 3s, so acknowledge first
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const { guildId } = interaction;
    const userId = interaction.user.id;

    try {
      const answers = readAppealAnswers(interaction.fields);

      // Save first: if a check below fails, pressing Appeal again reopens the form prefilled
      const draft = await BanAppeal.findOneAndUpdate(
        { guildId, userId, status: "draft" },
        { $set: { answers, expiresAt: new Date(Date.now() + DRAFT_TTL_MS) } },
        { upsert: true, new: true }
      );

      if (!USERNAME.test(answers.username)) {
        return respond(
          interaction,
          "error",
          "That doesn't look like a valid Roblox username (3-20 letters, numbers or underscores). Press **Appeal Ban** to fix it. Your answers were saved."
        );
      }

      const robloxUser = await lookupRobloxUser(answers.username).catch(() => null);
      if (!robloxUser?.id) {
        return respond(
          interaction,
          "error",
          `I couldn't find the Roblox user **${answers.username}**. Press **Appeal Ban** to fix the username. Your answers were saved.`
        );
      }

      // The account must have an active ban before anything is sent to staff.
      // If Roblox can't confirm it, the appeal is NOT sent (the draft is kept so they can retry).
      let ban;
      try {
        ban = getBanState(await getRestriction(robloxUser.id));
      } catch (error) {
        console.error("[BanAppeal] Couldn't verify ban at submit time:", error);
        return respond(
          interaction,
          "error",
          "I couldn't verify your ban with Roblox right now, so your appeal wasn't sent. Your answers were saved. Press **Appeal Ban** to try again in a moment."
        );
      }

      if (ban.state === "none") {
        return respond(interaction, "info", `**${robloxUser.name}** doesn't have an active game ban, so there's nothing to appeal.`);
      }
      if (ban.state === "expired") {
        return respond(interaction, "info", `The ban on **${robloxUser.name}** has already expired, so there's nothing to appeal.`);
      }

      const channel = await interaction.client.channels.fetch(cfg().reviewChannelId).catch(() => null);
      if (!channel?.isSendable()) {
        console.error("banAppeals.reviewChannelId is missing or invalid (set it in /settings)");
        return respond(interaction, "error", "The appeals channel isn't set up. Please tell an administrator.");
      }

      // Atomic draft -> pending. The unique pending index also blocks a second appeal.
      let appeal;
      try {
        appeal = await BanAppeal.findOneAndUpdate(
          { _id: draft._id, status: "draft" },
          {
            $set: { status: "pending", submittedAt: new Date(), robloxId: String(robloxUser.id), robloxName: robloxUser.name },
            $unset: { expiresAt: 1 },
          },
          { new: true }
        );
      } catch (error) {
        if (error.code === 11000) return respond(interaction, "warn", "You already have an appeal waiting for review.");
        throw error;
      }
      if (!appeal) return respond(interaction, "warn", "This appeal was already submitted.");

      try {
        const message = await channel.send({
          components: [reviewCard(appeal)],
          flags: V2,
          allowedMentions: { parse: [] },
        });
        await BanAppeal.updateOne({ _id: appeal._id }, { reviewChannelId: channel.id, reviewMessageId: message.id });

        // Private discussion space for reviewers (silently skipped without permission)
        await message
          .startThread({ name: `Appeal · ${robloxUser.name}`.slice(0, 100), autoArchiveDuration: 1440 })
          .catch(() => {});
      } catch (error) {
        console.error("Ban appeal post error:", error);

        // Nothing reached staff, so turn it back into a draft they can resubmit
        await BanAppeal.updateOne(
          { _id: appeal._id, status: "pending" },
          { $set: { status: "draft", expiresAt: new Date(Date.now() + DRAFT_TTL_MS) }, $unset: { submittedAt: 1 } }
        ).catch(() => {});

        return respond(
          interaction,
          "error",
          "I couldn't send your appeal to staff. Your answers were saved, so press **Appeal Ban** and submit again."
        );
      }

      return respond(
        interaction,
        "success",
        "**Appeal submitted!** Staff will review it soon and you'll get a DM with the result. Keep your DMs open."
      );
    } catch (error) {
      console.error("Ban appeal submit error:", error);
      return respond(interaction, "error", "Something went wrong submitting your appeal. Please try again.").catch(() => {});
    }
  },
};