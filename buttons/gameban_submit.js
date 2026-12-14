const GameBanRequest = require("../schemas/gamebanrequests");
const updateUserRestriction = require("../cloudmodules/cloud-api-ban.js");
const {
  steps, cfg, isStaff, normalizeAnswers, nextIncompleteStep, getDraft,
  claimDraft, releaseDraft, lookupRobloxUser, describeError,
  approvalEnabled, approvalChannelId, DRAFT_TTL_MS,
} = require("../utils/gamebanSystem");
const { reviewCard, approvalCard, logCard, parseYesNo } = require("../utils/gamebanUi");
const { notice, text, V2 } = require("../utils/ui");

const reply = (interaction, kind, message) =>
  interaction.editReply({ components: [notice(kind, message)], flags: V2 });

module.exports = {
  customID: "gameban_submit",

  async execute(interaction) {
    await interaction.deferUpdate();

    const { guildId } = interaction;
    const userId = interaction.user.id;

    if (!isStaff(interaction.member)) {
      return reply(interaction, "error", "You do not have permission to submit game bans.");
    }

    const draft = await getDraft(guildId, userId);
    if (!draft) return reply(interaction, "warn", "There's no active request. It may have expired or already been submitted.");

    const answers = normalizeAnswers(draft.answers);
    if (nextIncompleteStep(answers) !== -1) {
      return reply(interaction, "warn", "Some sections are still empty. Press **Game Ban** on the staff panel to finish them.");
    }

    // Atomic lock: a double click can only win once. The loser stays silent, the winner edits the message.
    const claimed = await claimDraft(draft._id);
    if (!claimed) return;

    // Failure before anything was sent or applied: unlock and bring the review card back so they can retry
    const fail = async (message) => {
      await releaseDraft(draft._id).catch(() => {});
      return interaction.editReply({
        components: [notice("error", message), reviewCard({ steps, answers })],
        flags: V2,
      });
    };

    const { username, proof, duration, pubreason, privreason, exalts } = answers;
    const durationDays = Number(duration);
    const excludeAlts = parseYesNo(exalts);
    const approval = approvalEnabled();

    let robloxUser;
    let statusCode;

    try {
      if (!Number.isFinite(durationDays) || durationDays < 0 || durationDays > 36500) {
        return await fail("The ban duration is invalid. Edit the Target section and pick a duration.");
      }

      robloxUser = await lookupRobloxUser(username);
      if (!robloxUser?.id) {
        return await fail(`Could not find the Roblox user **${username}**. Edit the Target section and check the username.`);
      }

      if (approval) return await sendForApproval(interaction, { draft, answers, robloxUser, fail });

      statusCode = await updateUserRestriction(
        true,
        String(robloxUser.id),
        durationDays * 24 * 60 * 60,
        privreason,
        pubreason,
        excludeAlts
      );
    } catch (error) {
      console.error("[GameBan] Submission failed:", error);
      return fail(describeError(error)).catch(() => {});
    }

    // No approval needed: the ban is applied from here on, so nothing below may undo it or offer a retry
    await GameBanRequest.updateOne(
      { _id: draft._id },
      {
        $set: { status: "applied", appliedAt: new Date(), robloxId: String(robloxUser.id), robloxName: robloxUser.name },
        $unset: { expiresAt: 1, submittingAt: 1 },
      }
    ).catch((err) => console.error("[GameBan] Failed to record applied ban:", err));

    await reply(
      interaction,
      "success",
      `Successfully banned **[${robloxUser.name}](https://www.roblox.com/users/${robloxUser.id}/profile)**.`
    ).catch(() => {});

    const logChannel = cfg().logChannelId ? await interaction.client.channels.fetch(cfg().logChannelId).catch(() => null) : null;
    await logChannel
      ?.send({
        components: [logCard({ robloxUser, durationDays, pubreason, privreason, proof, excludeAlts, submittedBy: userId, statusCode })],
        flags: V2,
        allowedMentions: { parse: [] },
      })
      .catch((err) => console.error("[GameBan] Failed to send log:", err));
  },
};

/** Turns the draft into a pending request and posts it for approval. Nothing is banned yet. */
async function sendForApproval(interaction, { draft, robloxUser, fail }) {
  const channel = await interaction.client.channels.fetch(approvalChannelId()).catch(() => null);
  if (!channel?.isSendable()) {
    return fail("The approval channel isn't set up, or I can't post there. Please tell an administrator to check **Game Ban > Approval channel** in /settings.");
  }

  // Atomic draft -> pending. The Roblox account is saved now, so approvers see the real one.
  const request = await GameBanRequest.findOneAndUpdate(
    { _id: draft._id, status: "draft" },
    {
      $set: { status: "pending", submittedAt: new Date(), robloxId: String(robloxUser.id), robloxName: robloxUser.name },
      $unset: { expiresAt: 1, submittingAt: 1 },
    },
    { new: true }
  );
  if (!request) return;

  const approverRoles = cfg().approverRoleIds ?? [];

  try {
    const message = await channel.send({
      components: [
        ...(approverRoles.length ? [text(`🔔 ${approverRoles.map((id) => `<@&${id}>`).join(" ")} a game ban request needs a decision.`)] : []),
        approvalCard(request),
      ],
      flags: V2,
      allowedMentions: { roles: approverRoles },
    });

    await GameBanRequest.updateOne({ _id: request._id }, { $set: { reviewChannelId: channel.id, reviewMessageId: message.id } });

    return reply(interaction, "success", `**Sent for approval.** An approver will review it in ${channel}. [Jump to the request](${message.url})`);
  } catch (error) {
    console.error("[GameBan] Failed to post the approval request:", error);

    // Nothing reached the approvers, so it goes back to being a draft they can resubmit
    await GameBanRequest.updateOne(
      { _id: request._id, status: "pending" },
      {
        $set: { status: "draft", expiresAt: new Date(Date.now() + DRAFT_TTL_MS) },
        $unset: { submittedAt: 1, robloxId: 1, robloxName: 1 },
      }
    ).catch(() => {});

    return fail("I couldn't post the request in the approval channel. Check my permissions there and try again.");
  }
}
