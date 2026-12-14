# Round 6: game bans need approval

Set an Approval channel in /settings > Game Ban and every game ban goes through an approver.
Clear the Approval channel and bans apply immediately again, exactly as before.

Flow
1. Staff fill in the ban form and press "Submit for approval" (the Roblox account is looked up and saved now).
2. A request card appears in the approval channel, pinging the approver roles, with Approve and Deny buttons.
3. Approve -> the ban is applied, the card is updated, it is logged (with who requested and who approved) and the requester gets a DM.
   Deny -> optional reason, the card is updated and the requester gets a DM. Nothing is banned.

Rules
- Approver roles are set in /settings > Game Ban. Until some are set, only administrators can approve.
- Nobody can approve their own request, except administrators.
- Double clicks and two approvers at once can't ban twice (same database lock as before).
- If Roblox rejects the call, the request stays pending and can be approved again.
- If the approval message can't be posted, the form is kept so the staff member can resubmit.

New settings: Game Ban > Approval channel, Game Ban > Approver roles.
