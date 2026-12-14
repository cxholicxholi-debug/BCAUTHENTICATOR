# Round 2: the rest of the bot

## Security (these were open to every member of the server)
- /ban, /kick (in-game), /force-end-patrol, /bind, /clearbinds had NO permission checks
- /bind + /update let anyone bind a Roblox rank to an admin role and give themselves that role
  -> binds now need Manage Roles, can't bind roles above you, Administrator roles need an administrator
- All of them check permissions in code as well as Discord's defaults

## Bugs fixed
- /kick printed "undefined" for the moderator and never answered on a 401/403 (axios throws)
- /warn lost its edit history (command wrote different field names than the schema)
- /force-update-nicknames counted failures as successes, loaded every server's users, one Roblox request per user
- /bind remove deleted that rank from EVERY group; the Prev/Next buttons fought with the router
- /addmod replaced the role's permissions instead of adding to them
- /current-on-duty broke past 25 staff (embed field limit)
- Ticket close timer was lost on restart, leaving closed ticket channels behind
- Dead handlers removed: utils/ticketUtils.js, modals/ticketModal.js
- No command existed to post the unified staff panel -> /send-staff-panel

## Modernised (Components V2, no embeds)
ban, kick, warn, force-update-nicknames, force-end-patrol, playercount, current-on-duty, bind, clearbinds, update

## New
- /settings: Moderation (log channel) and Tickets (staff roles, 3 categories, transcript channel)
- Ticket transcripts saved to the transcript channel when a ticket closes
- Mod log for ban, warn, kick and force-end
- Hardcoded IDs moved into /settings (verify channel, ticket categories and roles, mod log)
