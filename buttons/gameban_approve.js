const GameBanRequest = require("../schemas/gamebanrequests");
const updateUserRestriction = require("../cloudmodules/cloud-api-ban.js");
const { cfg, claimRequest, releaseRequest, normalizeAnswers } = require("../utils/gamebanSystem");
const { approvalCard, logCard, parseYesNo } = require("../utils/gamebanUi");
const { authorize, decidedLabel, isOwnRequest, approvalError, notifyRequester } = require("../utils/gamebanApproval");
const { isAdmin } = require("../utils/guards");
const { respond, notice, V2, EPHEMERAL_V2 } = require("../utils/ui");

const warn = (interaction, kind, message) =>
  interaction.followUp({ components: [notice(kind, message)], flags: EPHEMERAL_V2 }).catch(() => {});

module.exports = {
  customID: "gameban_approve", // handles gameban_approve:<requestId>

  async execute(interaction) {
    const request = await authorize(interaction);
    if (!request) return;

    if (request.status !== "pending") {
      return respond(interaction, "warn", `This request was already ${decidedLabel(request.status)}.`);
    }
    if (isOwnRequest(request, interaction) && !isAdmin(interaction.member)) {
      return respond(interaction, "error", "You can't approve your own ban request. Another approver needs to do it.");
    }

    // The Roblox call can take a moment, so acknowledge now and edit the card afterwards
    await interaction.deferUpdate();

    // Atomic lock: a double click or a second approver can't apply the ban twice
    const claimed = await claimRequest(request._id);
    if (!claimed) return warn(interaction, "warn", "Someone is already handling this request.");

    const answers = normalizeAnswers(claimed.answers);
    const durationDays = Number(answers.duration);
    const excludeAlts = parseYesNo(answers.exalts);

    let statusCode;
    try {
      statusCode = await updateUserRestriction(
        true,
        String(claimed.robloxId),
        durationDays * 24 * 60 * 60,
        answers.privreason,
        answers.pubreason,
        excludeAlts
      );
    } catch (error) {
      console.error("[GameBan] Applying an approved ban failed:", error.message);

      // Nothing was banned, so unlock it and let an approver try again
      await releaseRequest(claimed._id).catch(() => {});
      return warn(interaction, "error", `${approvalError(error)}\nThe request is still pending, so you can try again.`);
    }

    // The ban is applied from here on, so nothing below may undo it
    const applied =
      (await GameBanRequest.findOneAndUpdate(
        { _id: claimed._id },
        {
          $set: { status: "applied", reviewedBy: interaction.user.id, reviewedAt: new Date(), appliedAt: new Date(), apiStatus: statusCode },
          $unset: { submittingAt: 1 },
        },
        { new: true }
      ).catch((err) => console.error("[GameBan] Failed to record the approval:", err))) ?? { ...claimed, status: "applied", reviewedBy: interaction.user.id, reviewedAt: new Date() };

    await interaction
      .editReply({ components: [approvalCard(applied)], flags: V2, allowedMentions: { parse: [] } })
      .catch((err) => console.error("[GameBan] Failed to update the approval card:", err));

    const logChannel = cfg().logChannelId ? await interaction.client.channels.fetch(cfg().logChannelId).catch(() => null) : null;
    await logChannel
      ?.send({
        components: [
          logCard({
            robloxUser: { id: claimed.robloxId, name: claimed.robloxName },
            durationDays,
            pubreason: answers.pubreason,
            privreason: answers.privreason,
            proof: answers.proof,
            excludeAlts,
            submittedBy: claimed.userId,
            approvedBy: interaction.user.id,
            statusCode,
          }),
        ],
        flags: V2,
        allowedMentions: { parse: [] },
      })
      .catch((err) => console.error("[GameBan] Failed to send log:", err));

    const dmSent = await notifyRequester(interaction.client, applied, interaction.guild.name);
    if (!dmSent) warn(interaction, "info", "**Banned.** I couldn't DM the staff member who asked for it (their DMs are closed).");
  },
};
