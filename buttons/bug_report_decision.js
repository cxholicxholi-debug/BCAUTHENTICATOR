const { PermissionsBitField } = require("discord.js");
const { section } = require("../utils/settings");
const mongoose = require("mongoose");

const BugReport = require("../schemas/BugReporttemp");
const { reviewCard, decisionCard } = require("../utils/bugReportUi");
const { respond, V2 } = require("../utils/ui");

const ACTIONS = {
  bugreport_approve: "approved",
  bugreport_deny: "denied",
};

module.exports = {
  customID: "bugreport_decision",

  async execute(interaction) {
    const client = interaction.client;

    if (!interaction.inGuild()) {
      return respond(interaction, "error", "This action can only be used inside the server.");
    }

    const roleIds = section("bugReports", interaction.guildId).reviewRoleIds || [];
    const hasStaffRole = roleIds.some((id) => interaction.member.roles?.cache?.has(id));
    const isAdmin = interaction.memberPermissions?.has(PermissionsBitField.Flags.Administrator);

    if (!hasStaffRole && !isAdmin) {
      return respond(interaction, "error", "You do not have permission to review bug reports.");
    }

    const [action, reportId] = interaction.customId.split(":");
    const status = ACTIONS[action];

    if (!status || !mongoose.isValidObjectId(reportId)) {
      return respond(interaction, "error", "This bug report button is invalid.");
    }

    try {
      // Atomic: if two reviewers click at once, only one decision lands
      const report = await BugReport.findOneAndUpdate(
        { _id: reportId, guildId: interaction.guildId, status: "pending" },
        { status, reviewedBy: interaction.user.id, reviewedAt: new Date() },
        { new: true }
      );

      if (!report) {
        const existing = await BugReport.findOne({ _id: reportId, guildId: interaction.guildId });
        return existing
          ? respond(interaction, "warn", `This report has already been ${existing.status}.`)
          : respond(interaction, "error", "This bug report could not be found.");
      }

      const payload = (withImage) => ({
        components: [reviewCard(report, { withImage })],
        flags: V2,
        allowedMentions: { parse: [] },
      });

      // Re-render the card in place: new color, status, reviewer, buttons gone
      await interaction.update(payload(true)).catch(() => interaction.update(payload(false)));

      const submitter = await client.users.fetch(report.userId).catch(() => null);
      await submitter
        ?.send({ components: [decisionCard(status, report, interaction.user.id)], flags: V2 })
        .catch((err) => console.warn(`Could not DM bug report submitter ${report.userId}:`, err.message));
    } catch (error) {
      console.error("Bug report decision error:", error);
      return respond(interaction, "error", "An error occurred while processing this decision. Please check the bot console.");
    }
  },
};