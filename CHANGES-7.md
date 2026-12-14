# Round 7: British Columbia, Canada + multi-server

## Rebrand
"Vancouver Community Roleplay" / "VCRP" is now **British Columbia, Canada** everywhere: panels, forms, footers,
the bot status and warn IDs (new warns are `BC1`, `BC2`... old `VCRP` IDs still work).
Each server can rename it in `/settings` > Branding (default: British Columbia, Canada).

## Every server has its own setup
- Roles, channels and options are saved per server (`/settings`). A new server starts empty and never sees another server's IDs.
- **Roblox** universe + API key are per server: `/set-api-key key:<key> universe-id:<id>` (or `/settings` > Roblox).
  It applies instantly. It no longer rewrites config.json or restarts the bot.
- **Anti-nuke** uses the server's own log channel, exempt list and Verified/Unverified roles (from `/verify config`).
- **Word filter** is a setting now (`/settings` > Word Filter). Off until a server adds words.
- **Tickets** are tracked per server (one open ticket per type *per server*).
- **Sessions** reminders use each server's own reminder time.
- `/enableupdate` works for the server owner (or the "Unlock role" in `/settings` > Anti-Nuke) instead of requiring a role named "Community Founder".
- New **/setup**: shows what is configured and what is still missing in this server.
- When the bot joins a server it posts a short "run /setup" message.

## Your original server
On first start the bot finds the server that contains the IDs from the old config.json (now under `"legacy"`), copies
them into that server's saved settings once (without overwriting anything already saved) and keeps the word filter ("lloyd") there.

## Bot-wide values
`TOKEN`, `APP_ID`, `MONGOURL`, `OWNER_ID`, `DEV_GUILD_ID`, `SECRETS_KEY` can be set in config.json or as environment variables
(environment wins). `/maintenance` is owner-only. With `DEV_GUILD_ID` set, owner-only commands register only in that server.
Set `SECRETS_KEY` to any long random text to encrypt every server's saved Roblox key in the database.

## Fixes found on the way
- Ban appeals, LOA and the staff-application buttons read config.json directly, so `/settings` changes were ignored. They now use `/settings`.
- Removed unused `utils/config.js` and `utils/permissionUtils.js`.

Run `npm test` to check that every file loads and that servers stay separate.

## Round 7b: startup fixes
- **Old node_modules:** the bot checks the installed discord.js at startup and, if it is older than 14.27, stops and tells you to delete `node_modules` and run `npm install`.
- **Command list is protected:** if any command fails to load, the slash command list on Discord is no longer replaced (before, a bad start could register 0 commands).
- **MongoDB password with special characters** (like `@`) is encoded automatically.
- **Database down:** commands answer "can't reach its database" straight away instead of timing out.
- **config.json is not included in this zip.** Keep your own. If you don't have one, copy `config.example.json` to `config.json` and fill in `TOKEN`, `APP_ID` and `MONGOURL`.
