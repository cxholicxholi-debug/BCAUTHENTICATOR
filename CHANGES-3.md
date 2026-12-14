# Round 3: new features

## /infraction (staff discipline)
issue / list / view / remove. Types: warning, strike, suspension, demotion, note.
Case numbers per server, DM to the staff member (not for notes), log channel, removed cases stay on file.
Reaching the strike limit pings the alert role. Staff can always see their own record.
Right-click a member > Apps > Infractions for the same record.

## /session (trainings and events)
create / cancel / list. RSVP buttons (Going / Maybe / Can't make it), reminder before the start,
"starting now" ping, the card closes itself. Time input: `in 2h 30m`, `2026-10-25 18:00` (UTC or with an offset), or a Discord timestamp.

## /roblox-info + right-click "Roblox profile"
Avatar, account age, "new account" warning. Staff also see the game ban status and the linked Discord member.

## Right-click "Report message"
Sends the message to a staff channel with a jump link. 30 second cooldown per reporter.

## /settings
New categories: Infractions, Sessions. New Moderation field: Report channel.

## Other
index.js: context menu commands now go through the router (one-line change).
events/ready.js: starts the session scheduler.
