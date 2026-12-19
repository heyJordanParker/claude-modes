# Changelog

## [3.0.8]

- Reading the roles of a project, or the role of a session, through roles/Roles asks one session instead of every session, so cmod serve no longer floods with Roles asks. Entering and cycling a role still reach every session.

## [3.0.7]

- Roles installs and loads again with cmod 25.2.3. cmod now needs cmod-claude-code, and the roles marketplace lists it beside cmod, so Claude Code finds every dependency there.

## [3.0.6]

- A new session in a project whose roles refuse a tool, Skill, or Agent type refuses its offers from the session's start again. Roles 3.0.5 started hearing offers only once it read the role files again, so a session that started from the roles Roles kept for its project offered and ran a refused tool at first.

## [3.0.5]

- Roles hears Claude Code's tool, Skill, and Agent type offers only while a role refuses one. A project with no such role no longer waits on Roles for each offer, which took 785 ms an offer on a busy session.

## [3.0.4]

- A session in a role refuses what its role refuses on the first tool call after a plugin reload, and its first prompt note names the role. Roles keeps the role files it read for each project, so a reload, and a new session in that project, starts from them at once.
- Roles reads the role files without the claude-roles program. A slow or stopped program delays only the hook scripts, so a new session still starts in its starting role, or its Agent's role, at its first prompt, and `list_roles` answers at once.

## [3.0.3]

- A session saved in a role whose file is gone shows no role below the prompt or through `roles/Roles`. Such a session refuses nothing, and it showed the old role's name before.

## [3.0.2]

- Roles steps aside for cmod-claude-code again, because that plugin keeps its name. Roles 3.0.1 drew a second role pill beside it.

## [3.0.1]

- Roles steps aside for cmod-claudecode-ui, the new name of cmod-claude-code's plugin, so a session draws one role pill and one Roles view while it runs.

## [3.0.0]

- The plugin is Roles, named `roles`, from heyJordanParker/claude-roles. A role is what an agent does now: its instructions, what it refuses and asks about, its hook scripts, and the rulebook rules scoped to it.
- Every name says role: role files live in `~/.claude/cmods/roles/` and a project's `.claude/cmods/roles/`, their keys sit under `metadata: roles:`, a Skill or Agent names its role with `roles.role`, and a rulebook rule with `metadata: { role }`. The commands are `/role`, `/roles`, and `/<role>`, the tool is `list_roles`, the option is `defaultRole`, the hook module is `claude-roles`, and the interfaces are `roles/Program` and `roles/Roles`.
- examples/ holds five classic roles to copy: architect, developer, reviewer, project-manager, and orchestrator.
- To move, install `roles@roles`, uninstall the plugin it replaces, move your role files and hook scripts into `~/.claude/cmods/roles/`, and rename each file's `metadata` key and each Skill's or Agent's key as above.

## [2.4.2]

- Roles 2.4.2 installs again. The 2.4.1 archive on GitHub did not match the checksum its marketplace entry listed, because two releases of 2.4.1 ran at once.

## [2.4.1]

- `roles/Roles` tells `Change { session, projectRoot }` once a session's Roles starts answering, so an app that asked before it was ready asks again at once instead of retrying on a timer.

## [2.4.0]

- Claude Code, Herdr, and the browser can draw Roles for any session through the `roles/Roles` interface: the roles, the session's role and tab, entering a role, and cycling to the next one.
- While cmod-claude-code runs in a session, it draws the role pill and the Roles view there in place of Roles' own. `/role`, `/roles`, and shift+tab stay in Roles.
- Roles runs on @cmodjs/core 21.4.1.

## [2.3.0]

- The role below the prompt draws as a dim `role` label and a pill in the role's color, as other mods draw their badges.
- Roles runs on @cmodjs/core 20.17.5.

## [2.2.9]

- An idle session with Roles redraws less, because Roles runs on @cmodjs/core 20.16.0, which repaints conversation rows only when a value they show changes.

## [2.2.8]

- An idle session with Roles no longer uses about a quarter of a CPU core, because Roles runs on @cmodjs/core 20.13.0, which hears Skill, Agent, and role file changes without polling.

## [2.2.7]

- Roles finds rulebook when a session starts while the cmod plugin is still starting, because Roles runs on @cmodjs/core 20.10.0, which waits for it.
- When cmod does not answer, Roles writes a warning to the Log instead of an error, because the person cannot act on it.

## [2.2.6]

- rulebook runs only the current role's rules even when the session stalls for a moment. Roles' answer to rulebook's check no longer gives up after 1 second.

## [2.2.5]

- A fork keeps its role when it starts while the cmod plugin is still starting, because Roles runs on @cmodjs/core 20.9.1.

## [2.2.4]

- A session starts without waiting on Roles. The `SessionStart` hook scripts run as it starts, and Claude reads their context with the next prompt, so a fork's first message no longer waits about 30 seconds.
- The first prompt waits for one read of the role files, not for the extra reads that file changes start while it runs.
- Roles runs on @cmodjs/core 20.9.

## [2.2.3]

- A new session's first prompt, such as the mail a fork starts on, carries the role note, because Roles runs on @cmodjs/core 20.8.

## [2.2.2]

- Roles runs on cmod 20.6, and needs cmod 20.6.0 or later.

## [2.2.1]

- Roles runs on cmod 20.4, and needs cmod 20.4.0 or later.

## [2.2.0]

- A `deny` rule that names a `tool` hides the tool from Claude and from ToolSearch, and a role switch updates the tool list of the session and each running subagent at once.
- Roles runs on cmod 20.3, and needs cmod 20.3.0 or later.

## [2.1.0]

- A `deny` rule that names a `subagent` or the new `skill` target hides it from Claude, and refuses a start or a call of it with the role in the reason.
- Roles runs on cmod 20.1, and needs cmod 20.1.0 or later.

## [2.0.4]

- Roles runs on cmod core 19.

## [2.0.3]

- Roles runs on cmod 18.1, and needs cmod 18.1.0 or later.

## [2.0.2]

- `list_roles` names why Roles could not read the roles also when it never read them, instead of saying only that no roles are defined.

## [2.0.1]

- `list_roles` names the reason when Roles could not read the roles again, above the problems in the role files, and lists the roles it read last.
- Changes that arrive together, such as the Skill and Agent lists filling in when a session starts, read the roles once instead of once each.

## [2.0.0]

- A role file keeps its keys under `metadata: roles:`, where cmod keeps each mod's own settings, and only `description` stays at the top of the frontmatter. Move `order`, `color`, `deny`, `ask`, `lasts`, and `after` under `metadata: roles:`. A file with those keys at the top loads as a role with no rules. `examples/` and the docs show the new form.
- A Skill or an Agent names its role as `role` under `metadata: roles:`. The old `roles.role: <name>` line still reads.
- One `claude-roles` program serves every session on the computer again, as in 1.4.0. cmod 18 answers the mod's call for it.
- The mod reads the role files with cmod's `fs.find`, and the Skills and Agents with `skills.list` and `agents.list`, which also list the ones plugins ship. The program only runs hook scripts.
- Roles reads everything again as soon as a role file, a hook script, a Skill, or an Agent changes, instead of before each prompt.
- Roles needs cmod 18.0.3 and builds on `@cmodjs/core` 18.0.3.

## [1.4.1]

- Each session runs its own `claude-roles` again, as in 1.3.1. In 1.4.0, new sessions got no roles, because cmod 17.2.1 never answered the mod's call for the shared program. The shared program returns once cmod answers that call.

## [1.4.0]

- One `claude-roles` program serves every session on the computer, instead of one per session. cmod runs it as a `singleInstance` program, and the mod calls it through cmod's `roles/Program` provider, so the program opens no port and needs no token.
- The mod reads each Agent's and Skill's `roles.role` metadata with cmod's `fs.find`, so the program no longer reads Skills or Agents.
- Roles builds on `@cmodjs/core` 16.6.2.

## [1.3.1]

- A session with no role yet starts in the starting role at its next prompt. That covers a session running when Roles 1.3.0 installs, whose role the old program held, and a session Roles is installed into.

## [1.3.0]

- Roles no longer copies every conversation into `sessions.db`. The copy made each Claude Code event wait while the program read the transcript, and grew the file without bound. Delete `~/.local/share/cmod/data/roles/sessions.db` to get the space back.
- The role lives in the mod's session state. It comes back on `--resume`, and a fork starts with it. An event no hook script listens to in the current role no longer waits on the program.
- The `claude-roles` terminal command is gone, with `sessions`, `show`, `set`, `copy`, `current`, `watch`, `import`, `export`, and `check`. The `list_roles` tool lists every problem `check` listed.

## [1.2.0]

- Switching roles several times in a row gives Claude one note, with the last role's rules, beside your next prompt. Before, Claude read a note for every switch.
- Roles runs on Claude Mod Manager 8.8.
- A role file names its `color`, one of an Agent's colors: `red`, `blue`, `green`, `yellow`, `purple`, `orange`, `pink`, or `cyan`. The Role widget and the Roles view draw the role's name in it.
- A slow answer from cmod about which mods start and stop no longer keeps Roles from hearing rulebook's checks for the whole session.

## [1.1.0]

- Claude lists the roles with the `list_roles` tool: each role in order, what it refuses, asks about, and enters, and the role the session and each subagent is in.
- The Role widget draws below the prompt in a new install. You move it above the prompt in Settings, under cmod, Widgets.
- Roles runs on Claude Mod Manager 8.7.

## [1.0.0]

The first release, built on Claude Mod Manager 8.3.

- Roles are Markdown files: `deny` and `ask` rules with cmod's `!` patterns, `lasts: turn`, `after` transitions, and the rules Claude reads.
- Claude reads the role's rules when the conversation starts, and again as a note each time the role changes. Each subagent reads its own role's rules.
- Hooks are TypeScript files that import `defineHook` from `claude-roles`.
- Agents and Skills enter a role with `roles.role` in their frontmatter's `metadata`, so a Skill still uploads to claude.ai and the Skills API.
- A saved change applies to the next event, with no restart.
- shift+tab, `/role`, `/<role>`, and the Role widget switch roles. shift+tab is the `cycle` hotkey, which you change in Settings, under roles, Hotkeys. You place the Role widget above the prompt in Settings, under cmod, Widgets.
- The **Starting role** option, in `/config` or a project's `options.json`, names the role new sessions start in.
- `/roles` opens the Roles view in the Sidebar: each role with what it refuses and how it ends, the hook scripts, every problem in your files, and the starting role.
- A rulebook rule with `metadata: { role: <name> }` runs only for an agent in that role. Roles answers rulebook's `Check` with the rules outside the agent's role, and rulebook runs every check.
- Other mods read and enter roles and fill the Roles view's role tab through `mod.dependencies.roles`.
- `claude-roles` keeps every session in one SQLite store, with `sessions`, `show`, `set`, `copy`, `current`, `watch`, `import`, `export`, and `check`. `export --as claude` writes a session back as a transcript to resume on another machine.
