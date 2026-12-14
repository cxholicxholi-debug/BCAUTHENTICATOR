const mongoose = require("mongoose");

const { section } = require("../utils/settings");
const StaffApplication = require("../schemas/staffapplications");
const { decisionCard, denyModal, resultCard } = require("../utils/staffApplicationUi");
const { respond, notice, V2, EPHEMERAL_V2 } = require("../utils/ui");

// customIds: staff_application_decision:approve:<id> | :deny:<id> (opens modal) | :denymodal:<id> (modal submit)
module.exports = {
  customID: "staff_application_decision",

  async execute(interaction) {
    const [, action, applicationId] = interaction.customId.split(":");

    if (!["approve", "deny", "denymodal"].includes(action) || !mongoose.isValidObjectId(applicationId)) {
      return respond(interaction, "error", "Invalid decision button.");
    }

    const allowedRoles = section("staffApplications", interaction.guildId).reviewRoleIds || [];
    const member = interaction.member;
    // With no reviewer roles set yet, anyone with Manage Server can review
    const canReview = allowedRoles.length
      ? allowedRoles.some((id) => member?.roles?.cache?.has(id))
      : member?.permissions?.has("ManageGuild");
    if (!canReview) {
      return respond(interaction, "error", "You don't have permission to review applications.");
    }

    // Deny asks for an optional reason first (must be the first response)
    if (action === "deny") return interaction.showModal(denyModal(applicationId));

    const status = action === "approve" ? "approved" : "denied";
    const note = action === "denymodal" ? interaction.fields.getTextInputValue("note").trim() || null : null;

    let application = null;

    try {
      // Atomic: if two reviewers click at once, only one decision lands
      application = await StaffApplication.findOneAndUpdate(
        { _id: applicationId, guildId: interaction.guildId, status: "pending" },
        { status, reviewedBy: interaction.user.id, reviewedAt: new Date(), reviewNote: note },
        { new: true }
      );

      if (!application) {
        const existing = await StaffApplication.findById(applicationId);
        if (!existing) return respond(interaction, "error", "This application no longer exists.");
        if (existing.guildId !== interaction.guildId) {
          return respond(interaction, "error", "This application belongs to another server.");
        }
        return respond(interaction, "warn", `This application has already been ${existing.status}.`);
      }

      const applicant = await interaction.client.users.fetch(application.userId).catch(() => null);

      const base = {
        components: [decisionCard(application, { avatarURL: applicant?.displayAvatarURL({ size: 128 }) })],
        flags: V2,
        allowedMentions: { parse: [] },
      };

      // Modern V2 message first; if it's an old embed-style message, clear legacy fields and retry.
      await interaction.update(base).catch(() => interaction.update({ ...base, content: "", embeds: [] }));

      let roleNote = null;
      const acceptedRoleId = section("staffApplications", interaction.guildId).acceptedRoleId;

      if (status === "approved" && acceptedRoleId) {
        const guildMember = await interaction.guild.members.fetch(application.userId).catch(() => null);

        if (!guildMember) {
          roleNote = "The applicant isn't in the server, so no role was given.";
        } else {
          await guildMember.roles.add(acceptedRoleId, "Staff application approved").catch((error) => {
            console.error("Could not assign staff role:", error);
            roleNote = `I couldn't give <@&${acceptedRoleId}>. Check my permissions and role order.`;
          });
        }
      }

      let dmFailed = !applicant;
      if (applicant) {
        await applicant
          .send({ components: [resultCard(status, interaction.guild.name, note)], flags: V2 })
          .catch(() => {
            dmFailed = true;
          });
      }

      const problems = [roleNote, dmFailed && "I couldn't DM the applicant (their DMs are closed)."]
        .filter(Boolean)
        .join("\n");

      if (problems) {
        await interaction.followUp({ components: [notice("warn", problems)], flags: EPHEMERAL_V2 }).catch(() => {});
      }
    } catch (error) {
      console.error("Staff application decision error:", error);

      // The card never updated, so don't leave a hidden decision behind
      if (application && !interaction.replied && !interaction.deferred) {
        await StaffApplication.updateOne(
          { _id: application._id, status },
          { status: "pending", reviewedBy: null, reviewedAt: null, reviewNote: null }
        ).catch(() => {});
      }

      return respond(interaction, "error", "An error occurred while processing this decision. Nothing was changed, so you can try again.").catch(() => {});
    }
  },
};