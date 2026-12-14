# Round 4: Appeal ticket -> Development Team ticket

Punishment appeals have their own system now, so the "Appeal a Punishment" ticket became "Development Team".

- New ticket type `dev` ("Development Team", button `ticket_dev`, channels named `dev-<name>`)
- Settings > Tickets: new "Development team role" and "Development category" (replaces "Appeal category").
  The old appeal category ID in config.json became the Development category.
  Until a Development team role is set, the staff role is used so a ticket never opens without anyone to help.
- A category that isn't set no longer makes ticket creation fail, the channel is just created without a category.
- Tickets already open as "appeal" can still be claimed and closed (kept as a hidden legacy type).
- Old ticket panels that still show the Appeal button now answer with a pointer to the Appeal Ban system.
- Re-send the ticket panel with /send-ticket send so it shows the Development Team option.
