# Changelog

## [2.4.2]

- Modes 2.4.2 installs again. The 2.4.1 archive on GitHub did not match the checksum its marketplace entry listed, because two releases of 2.4.1 ran at once.

## [2.4.1]

- `modes/Modes` tells `Change { session, projectRoot }` once a session's Modes starts answering, so an app that asked before it was ready asks again at once instead of retrying on a timer.

## [2.4.0]

- Claude Code, Herdr, and the browser can draw Modes for any session through the `modes/Modes` interface: the modes, the session's mode and tab, entering a mode, and cycling to the next one.
- While cmod-claude-code runs in a session, it draws the mode pill and the Modes view there in place of Modes' own. `/mode`, `/modes`, and shift+tab stay in Modes.
- Modes runs on @cmodjs/core 21.4.1.

## [2.3.0]

- The mode below the prompt draws as a dim `mode` label and a pill in the mode's color, as other mods draw their badges.
- Modes runs on @cmodjs/core 20.17.5.

## [2.2.9]

- An idle session with Modes redraws less, because Modes runs on @cmodjs/core 20.16.0, which repaints conversation rows only when a value they show changes.

## [2.2.8]

- An idle session with Modes no longer uses about a quarter of a CPU core, because Modes runs on @cmodjs/core 20.13.0, which hears Skill, Agent, and mode file changes without polling.

## [2.2.7]

- Modes finds rulebook when a session starts while the cmod plugin is still starting, because Modes runs on @cmodjs/core 20.10.0, which waits for it.
- When cmod does not answer, Modes writes a warning to the Log instead of an error, because the person cannot act on it.

## [2.2.6]

- rulebook runs only the current mode's rules even when the session stalls for a moment. Modes' answer to rulebook's check no longer gives up after 1 second.

## [2.2.5]

- A fork keeps its mode when it starts while the cmod plugin is still starting, because Modes runs on @cmodjs/core 20.9.1.

## [2.2.4]

- A session starts without waiting on Modes. The `SessionStart` hook scripts run as it starts, and Claude reads their context with the next prompt, so a fork's first message no longer waits about 30 seconds.
- The first prompt waits for one read of the mode files, not for the extra reads that file changes start while it runs.
- Modes runs on @cmodjs/core 20.9.

## [2.2.3]

- A new session's first prompt, such as the mail a fork starts on, carries the mode note, because Modes runs on @cmodjs/core 20.8.

## [2.2.2]

- Modes runs on cmod 20.6, and needs cmod 20.6.0 or later.

## [2.2.1]

- Modes runs on cmod 20.4, and needs cmod 20.4.0 or later.

## [2.2.0]

- A `deny` rule that names a `tool` hides the tool from Claude and from ToolSearch, and a mode switch updates the tool list of the session and each running subagent at once.
- Modes runs on cmod 20.3, and needs cmod 20.3.0 or later.

## [2.1.0]

- A `deny` rule that names a `subagent` or the new `skill` target hides it from Claude, and refuses a start or a call of it with the mode in the reason.
- Modes runs on cmod 20.1, and needs cmod 20.1.0 or later.

## [2.0.4]

- Modes runs on cmod core 19.

## [2.0.3]

- Modes runs on cmod 18.1, and needs cmod 18.1.0 or later.

## [2.0.2]

- `list_modes` names why Modes could not read the modes also when it never read them, instead of saying only that no modes are defined.

## [2.0.1]

- `list_modes` names the reason when Modes could not read the modes again, above the problems in the mode files, and lists the modes it read last.
- Changes that arrive together, such as the Skill and Agent lists filling in when a session starts, read the modes once instead of once each.

## [2.0.0]

- A mode file keeps its keys under `metadata: modes:`, where cmod keeps each mod's own settings, and only `description` stays at the top of the frontmatter. Move `order`, `color`, `deny`, `ask`, `lasts`, and `after` under `metadata: modes:`. A file with those keys at the top loads as a mode with no rules. `examples/` and the docs show the new form.
- A Skill or an Agent names its mode as `mode` under `metadata: modes:`. The old `modes.mode: <name>` line still reads.
- One `claude-modes` program serves every session on the computer again, as in 1.4.0. cmod 18 answers the mod's call for it.
- The mod reads the mode files with cmod's `fs.find`, and the Skills and Agents with `skills.list` and `agents.list`, which also list the ones plugins ship. The program only runs hook scripts.
- Modes reads everything again as soon as a mode file, a hook script, a Skill, or an Agent changes, instead of before each prompt.
- Modes needs cmod 18.0.3 and builds on `@cmodjs/core` 18.0.3.

## [1.4.1]

- Each session runs its own `claude-modes` again, as in 1.3.1. In 1.4.0, new sessions got no modes, because cmod 17.2.1 never answered the mod's call for the shared program. The shared program returns once cmod answers that call.

## [1.4.0]

- One `claude-modes` program serves every session on the computer, instead of one per session. cmod runs it as a `singleInstance` program, and the mod calls it through cmod's `modes/Program` provider, so the program opens no port and needs no token.
- The mod reads each Agent's and Skill's `modes.mode` metadata with cmod's `fs.find`, so the program no longer reads Skills or Agents.
- Modes builds on `@cmodjs/core` 16.6.2.

## [1.3.1]

- A session with no mode yet starts in the starting mode at its next prompt. That covers a session running when Modes 1.3.0 installs, whose mode the old program held, and a session Modes is installed into.

## [1.3.0]

- Modes no longer copies every conversation into `sessions.db`. The copy made each Claude Code event wait while the program read the transcript, and grew the file without bound. Delete `~/.local/share/cmod/data/modes/sessions.db` to get the space back.
- The mode lives in the mod's session state. It comes back on `--resume`, and a fork starts with it. An event no hook script listens to in the current mode no longer waits on the program.
- The `claude-modes` terminal command is gone, with `sessions`, `show`, `set`, `copy`, `current`, `watch`, `import`, `export`, and `check`. The `list_modes` tool lists every problem `check` listed.

## [1.2.0]

- Switching modes several times in a row gives Claude one note, with the last mode's rules, beside your next prompt. Before, Claude read a note for every switch.
- Modes runs on Claude Mod Manager 8.8.
- A mode file names its `color`, one of an Agent's colors: `red`, `blue`, `green`, `yellow`, `purple`, `orange`, `pink`, or `cyan`. The Mode widget and the Modes view draw the mode's name in it.
- A slow answer from cmod about which mods start and stop no longer keeps Modes from hearing rulebook's checks for the whole session.

## [1.1.0]

- Claude lists the modes with the `list_modes` tool: each mode in order, what it refuses, asks about, and enters, and the mode the session and each subagent is in.
- The Mode widget draws below the prompt in a new install. You move it above the prompt in Settings, under cmod, Widgets.
- Modes runs on Claude Mod Manager 8.7.

## [1.0.0]

The first release, built on Claude Mod Manager 8.3.

- Modes are Markdown files: `deny` and `ask` rules with cmod's `!` patterns, `lasts: turn`, `after` transitions, and the rules Claude reads.
- Claude reads the mode's rules when the conversation starts, and again as a note each time the mode changes. Each subagent reads its own mode's rules.
- Hooks are TypeScript files that import `defineHook` from `claude-modes`.
- Agents and Skills enter a mode with `modes.mode` in their frontmatter's `metadata`, so a Skill still uploads to claude.ai and the Skills API.
- A saved change applies to the next event, with no restart.
- shift+tab, `/mode`, `/<mode>`, and the Mode widget switch modes. shift+tab is the `cycle` hotkey, which you change in Settings, under modes, Hotkeys. You place the Mode widget above the prompt in Settings, under cmod, Widgets.
- The **Starting mode** option, in `/config` or a project's `options.json`, names the mode new sessions start in.
- `/modes` opens the Modes view in the Sidebar: each mode with what it refuses and how it ends, the hook scripts, every problem in your files, and the starting mode.
- A rulebook rule with `metadata: { mode: <name> }` runs only for an agent in that mode. Modes answers rulebook's `Check` with the rules outside the agent's mode, and rulebook runs every check.
- Other mods read and enter modes and fill the Modes view's mode tab through `mod.dependencies.modes`.
- `claude-modes` keeps every session in one SQLite store, with `sessions`, `show`, `set`, `copy`, `current`, `watch`, `import`, `export`, and `check`. `export --as claude` writes a session back as a transcript to resume on another machine.
