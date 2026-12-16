# The Roles view

`/roles` shows and hides the Roles view, a tab of the Sidebar beside the conversation. It takes the keyboard when it opens.

## Settings

- **Roles**: each role, with what it refuses, what it asks about, whether it lasts one turn, and what it enters after a call. Press a role to enter it.
- **New sessions start in**: the **Starting role** option, set under roles in `/config` or in a project's `.claude/cmods/roles/options.json`.
- **Hook scripts**: each script, its events, and its roles.
- **Problems**: each mistake in a role file, a script, or a Skill's or Agent's `roles.role` metadata, with its fix.
- **Folders**: where Roles reads role files and scripts.

## The role tab

A mod built on Roles can show its own Markdown in a first tab, through `showTab`. The tab appears when a mod fills it and goes when the mod calls `hideTab`. [api.md](api.md) shows both.
