# How it works

Modes is two parts: a mod that runs inside every Claude Code session, and the `claude-modes` program, one copy for the whole computer.

```text
Claude Code
└── the Modes mod                 src/, registered by hooks/register.ts
    │  holds the mode of the session and of each subagent (src/mode-state.ts)
    │  switches modes: commands, shift+tab, Skills, Agents, transitions, lasts: turn
    │  decides each tool call against the current mode's rules (cmod's permissions job)
    │  gives Claude the mode's rules (cmod's prompt job)
    │  draws the Mode widget and the Modes view, unless cmod-claude-code runs, answers other mods
    │  answers rulebook's Check with the rules outside each agent's mode
    │
    │  reads the mode files (cmod's fs.find) and each Agent's and Skill's modes.mode metadata (agents.list, skills.list)
    │
    │  modes/Program, when a file changes, and on each event a hook script listens to in the current mode
    ▼
claude-modes serve                cli/, one for the computer (cmod's singleInstance program)
├── definitions                   hook scripts, per project
├── engine                        runs hook scripts
└── modes                         modes/Modes, asks the session's mod for each answer
```

## Why two parts

A mod runs in Claude Code's hooks environment, which has no Node and no Bun. The program runs in Bun, so it can import a hook script from your disk, and give the script the network, processes, and files. The mod keeps everything else, the mode included, so an event no hook script listens to never waits on the program.

The program copies a language server: one copy serves every session on the computer, as one language server serves every editor window. cmod's `program` job runs it with `singleInstance`, and the program provides the `modes/Program` interface, so the mod calls it through cmod's providers, as a VS Code extension calls its language server.

## Where the mode lives

The mod keeps the mode of the session and of each subagent in cmod's `session` state. It comes back on `--resume`, and a fork of the conversation starts with it. The same state keeps each mode entered, with what entered it, for the `entries` method of the API.

## Gates and rules

The mod's state holds the mode of the session and of each subagent. cmod's `permissions` job reads the rules from that state before every call, so a rule applies only while its mode is the caller's mode. A rule's `!` patterns are cmod's own, so a mode file writes what cmod's permissions write. A `deny` rule that names a `tool`, a `subagent`, or a `skill` answers cmod's `beforeOffer` instead, which keeps it out of the agent's lists and refuses a call of it with the same reason. A mode switch that changes the tools the mode refuses calls `invalidateOffers` with `breakPromptCache`, so each agent's tool list follows the new mode at its next request. A switch that leaves the refused tools as they were keeps the prompt cache.

cmod's `prompt` job gives Claude the mode's rules at the start of the conversation, and adds them again as a note each time the mode changes. A subagent does not read the main conversation's notes, so the mod gives each subagent its mode's rules when it starts, and again with its next tool call after a Skill moves it to another mode.

## Talking to the program

The program opens no port. It connects to `cmod serve` with cmod's `connect()` and provides `modes/Program`, whose `hooks` and `hook` methods the mod calls through the program job's `provider`. `cmod serve` carries every call over its own socket, so no other process and no web page runs your hook scripts. The program keeps each project's hook scripts and each project's hook failures apart, because one copy serves every project.

## modes/Modes for other apps

The program also provides `modes/Modes`, so cmod-claude-code, Herdr, and the browser draw Modes for any session. The program holds no session's state, so each method asks the mods with `ask`: `Modes`, `Current`, `Enter`, and `Cycle` on `modes/Program`, each matched to one project or one session. The mod in that session answers from its own state, as a language server asks its client with `workspace/configuration`. The mod calls `changed` on `modes/Program` after each mode entry, tab change, and read of the mode files, and the program tells it on `modes/Modes` as `Change`. The mod listens again at each `cmod/Providers` `Change` for `modes/Program`, because a restarted program is a new provider.

## The key binding

Modes declares the hotkey `cycle`, `shift+tab` by default, in `defineMod`. cmod binds it in Claude Code's `keybindings.json`, keeps a key you bound yourself, and lets you change it in Settings, under modes, Hotkeys.

## Reloading

The mod reads everything again when cmod's `fs.onChange` sees a file change in a modes folder, and when `agents.onChange` or `skills.onChange` sees an Agent or a Skill change. cmod's `fs.find` keeps what it read of each file until the file changes. The program compares the time and size of every hook script, and loads them again when one changed. A hook answer that carries a new version, such as after a script fails, makes the mod read them again too. The mod adds a command for each new mode. A mode command whose file is gone answers that it no longer applies, because Claude Code has no call that removes a command.

## rulebook's checks

rulebook runs every check, and asks each `beforeCheck` listener on its `rulebook/Rules` interface before it checks a call or a reply. Modes answers `'off'` for each rule whose `metadata.mode` names a mode other than the mode of the agent the check is for, the subagent's when the check names a `task`, else the main agent's. It answers from the mode in session state, with no call, and keeps cmod's 10 second limit, because the runtime Modes runs in stalled for up to 2.3 seconds in a live session, and an answer that misses its limit runs every rule. rulebook knows nothing of modes, and Modes runs no check of its own.

Modes lists rulebook's providers when it starts, and again at each `Change` that cmod's `cmod/Providers` tells for `rulebook/Rules`. Each time it removes its old listeners and listens on every provider in the list, so a rulebook that reloads gets a listener again.
