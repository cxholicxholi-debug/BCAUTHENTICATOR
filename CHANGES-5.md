# Round 5: make ticket options without touching the code

/ticket-option create | edit | delete | list   (administrators only)

create: name, description, role (the team that handles it), and optionally category, emoji, color (hex),
style (Open button colour) and require_verified.
edit / delete: pick the option from a list that appears as you type (autocomplete).

- The ticket panel updates itself whenever options change. Panels posted with /send-ticket send are remembered.
  A panel posted before this update isn't tracked yet: run /send-ticket send once more.
- A panel holds up to 10 options (Discord allows 40 components in a message). 3 are built-in.
- Deleting an option hides it. Tickets that are already open under it can still be claimed and closed.
- Creating a deleted name again brings it back.
- Custom options open through one generic button (ticket_open:<id>), so no new files per option.
- Router: autocomplete is now supported (commands can export autocomplete(interaction)).
- Startup: custom options are loaded from the database next to the settings.
- Built-in options (Development Team, General Support, Internal Affairs) are still configured in /settings > Tickets.
