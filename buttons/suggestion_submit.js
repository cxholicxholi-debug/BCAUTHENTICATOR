const Suggestion = require("../schemas/suggestion");
const { section } = require("../utils/settings");
const forms = require("../utils/suggestionForm");
const { reviewCard, imageGallery, serverName } = require("../utils/suggestionUI");
const { notice, V2 } = require("../utils/ui");

module.exports = {
  customID: "suggestion_submit",

  async execute(interaction, client) {
    const filter = { guildId: interaction.guildId, userId: interaction.user.id, status: "draft" };
    const draft = await Suggestion.findOne(filter);

    if (!draft) {
      return interaction.update({
        components: [notice("error", "This form is no longer active. Press **Submit a Suggestion** on the panel to start again.")],
        flags: V2,
      });
    }

    await interaction.deferUpdate();

    // On failure the form comes back with the error on top, so they can fix it and retry
    const fail = (message) =>
      interaction.editReply({
        components: [notice("error", message), forms.renderDraft(draft)],
        flags: V2,
      });

    const answers = forms.normalizeAnswers(draft);
    const problems = forms.steps.flatMap((_, i) => forms.validate(i, answers));

    if (forms.nextIncompleteStep(draft.stepsDone) !== -1 || problems.length) {
      return fail(problems[0] ?? "Please complete the form before submitting.");
    }

    let saved = null;

    try {
      const channelId = section("suggestions", interaction.guildId).reviewChannelId;
      const channel = channelId ? await client.channels.fetch(channelId).catch(() => null) : null;

      if (
        !channel ||
        !channel.isTextBased() ||
        !channel.isSendable() ||
        channel.guildId !== interaction.guildId
      ) {
        return fail("The suggestion review channel is unavailable or is not in the correct server.");
      }

      // Atomic: a double click can only turn the draft into a suggestion once
      saved = await Suggestion.findOneAndUpdate(
        { _id: draft._id, status: "draft" },
        { $set: { status: "pending" }, $unset: { expiresAt: 1 } },
        { new: true }
      );
      if (!saved) return; // the first click is already handling it

      const send = (withImage) =>
        channel.send({
          components: [reviewCard(saved, { withImage })],
          flags: V2,
          allowedMentions: { parse: [] },
        });

      // If Discord rejects the image (dead link, odd host), post the card without it
      let reviewMessage;
      try {
        reviewMessage = await send(true);
      } catch (err) {
        if (!imageGallery(saved.reference)) throw err;
        reviewMessage = await send(false);
      }

      saved.reviewChannelId = channel.id;
      saved.reviewMessageId = reviewMessage.id;
      await saved.save();

      return interaction.editReply({
        components: [
          notice(
            "success",
            `Your suggestion has been submitted for staff review. Thank you for helping improve ${serverName()}!`
          ),
        ],
        flags: V2,
      });
    } catch (error) {
      console.error("Suggestion submission error:", error);

      // Nothing reached the review channel, so turn it back into a draft they can retry
      if (saved) {
        await Suggestion.updateOne(
          { _id: saved._id, status: "pending", reviewMessageId: null },
          { $set: { status: "draft", expiresAt: new Date(Date.now() + forms.DRAFT_TTL_MS) } }
        ).catch(() => {});
      }

      return fail("An error occurred while submitting your suggestion. Your answers are kept, so please try again.").catch(() => {});
    }
  },
};