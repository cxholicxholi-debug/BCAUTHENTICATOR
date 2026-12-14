const {
    SlashCommandBuilder,
    EmbedBuilder,
    MessageFlags,
    PermissionsBitField
} = require("discord.js");

const CommandSettings = require("../../schemas/commandSettings");

const { verifyRoles } = require("../../utils/verifyRoles");
const { section } = require("../../utils/settings");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("triggerantiraid")
        .setDescription("Manually trigger anti-raid protection against a user")
        .addUserOption(option =>
            option
                .setName("user")
                .setDescription("User to trigger protection against")
                .setRequired(true)
        )
        .addStringOption(option =>
            option
                .setName("reason")
                .setDescription("Reason for triggering protection")
                .setRequired(true)
                .setMaxLength(500)
        ),

    async execute(interaction) {
        if (!interaction.inGuild()) {
            return interaction.reply({
                content: "❌ This command can only be used in a server.",
                flags: MessageFlags.Ephemeral
            });
        }

        // Only administrators can manually trigger this action.
        if (
            !interaction.memberPermissions?.has(
                PermissionsBitField.Flags.Administrator
            )
        ) {
            return interaction.reply({
                content: "❌ You need Administrator permission to use this command.",
                flags: MessageFlags.Ephemeral
            });
        }

        const targetUser = interaction.options.getUser("user");
        const reason = interaction.options.getString("reason", true);


        if (targetUser.id === interaction.client.user.id) {
            return interaction.reply({
                content: "❌ You cannot trigger anti-raid against the bot.",
                flags: MessageFlags.Ephemeral
            });
        }

        await interaction.deferReply({
            flags: MessageFlags.Ephemeral
        });

        try {
            const guild = interaction.guild;
            const target = await guild.members
                .fetch(targetUser.id)
                .catch(() => null);

            if (!target) {
                return interaction.editReply(
                    "❌ That user is not a member of this server."
                );
            }

         

            const botMember = await guild.members.fetchMe();

            if (!botMember.permissions.has(
                PermissionsBitField.Flags.ManageRoles
            )) {
                return interaction.editReply(
                    "❌ The bot needs the Manage Roles permission."
                );
            }

            // This server's own Verified/Unverified roles are kept
            const verify = await verifyRoles(guild.id);
            const PROTECTED_ROLE_IDS = new Set([verify.verifiedRoleId, verify.unverifiedRoleId].filter(Boolean));

            const rolesToRemove = target.roles.cache.filter(role =>
                role.id !== guild.id &&
                !PROTECTED_ROLE_IDS.has(role.id) &&
                !role.managed &&
                role.editable &&
                role.position < botMember.roles.highest.position
            );

            let removedRoles = 0;
            let removalError = null;

            if (rolesToRemove.size > 0) {
                try {
                    await target.roles.remove(
                        rolesToRemove,
                        `Manual anti-raid trigger by ${interaction.user.tag}: ${reason}`
                    );

                    removedRoles = rolesToRemove.size;
                } catch (error) {
                    removalError = error.message;
                    console.error(
                        "[ANTI-RAID] Failed to remove roles:",
                        error
                    );
                }
            }

            // Persistently disable /update until a Community Founder unlocks it.
            let updateLocked = false;

            try {
                await CommandSettings.findOneAndUpdate(
                    { Guild: guild.id },
                    { $set: { updateDisabled: true } },
                    { upsert: true, new: true }
                );

                updateLocked = true;
            } catch (error) {
                console.error(
                    "[ANTI-RAID] Failed to disable /update:",
                    error
                );
            }

            const embed = new EmbedBuilder()
                .setColor(0xED4245)
                .setTitle("🚨 Manual Anti-Raid Trigger")
                .addFields(
                    {
                        name: "Target",
                        value: `${targetUser.tag}\n${targetUser.id}`,
                        inline: true
                    },
                    {
                        name: "Triggered By",
                        value: `${interaction.user.tag}\n${interaction.user.id}`,
                        inline: true
                    },
                    {
                        name: "Roles Removed",
                        value: String(removedRoles),
                        inline: true
                    },
                    {
                        name: "/update Status",
                        value: updateLocked
                            ? "🔒 Disabled until `/enableupdate` is used"
                            : "⚠️ Could not save the command lock",
                        inline: false
                    },
                    {
                        name: "Reason",
                        value: reason.slice(0, 1024),
                        inline: false
                    },
                    {
                        name: "Role Removal Result",
                        value: removalError
                            ? removalError.slice(0, 1024)
                            : "Role removal attempt completed.",
                        inline: false
                    }
                )
                .setTimestamp();

            const logChannelId = section("antiRaid", guild.id).logChannelId;

            if (logChannelId) {
                const logChannel = await guild.channels
                    .fetch(logChannelId)
                    .catch(() => null);

                if (logChannel?.isTextBased() && logChannel.isSendable()) {
                    await logChannel.send({
                        embeds: [embed],
                        allowedMentions: { parse: [] }
                    }).catch(error => {
                        console.error(
                            "[ANTI-RAID] Failed to send log:",
                            error
                        );
                    });
                }
            }

            return interaction.editReply({
                content:
                    `🚨 Manual anti-raid action completed for ${targetUser}.\n` +
                    `Roles removed: **${removedRoles}**\n` +
                    `/update lock: **${updateLocked ? "Enabled" : "Failed"}**`,
                allowedMentions: { parse: [] }
            });

        } catch (error) {
            console.error("[ANTI-RAID] Manual trigger failed:", error);

            return interaction.editReply(
                "❌ Failed to trigger anti-raid protection. Check the bot console."
            );
        }
    }
};