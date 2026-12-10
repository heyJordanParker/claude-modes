# Contributing

## Set up

You need [Bun](https://bun.sh) 1.2.21 or later, Claude Code 2.1.292 or later, and the cmod command 18.0.0 or later (`npm i -g @cmodjs/cli`).

```sh
git clone https://github.com/heyJordanParker/claude-modes.git
cd claude-modes
bun install
bun install --cwd cli
cmod sessions start "Try Modes" --plugin-dir .
```

`cmod sessions start --plugin-dir .` starts one Claude Code session that loads this checkout and runs its own copy of `claude-modes`, built from it. Every other session keeps the installed Modes. Never use `cmod link` to try a build: it loads the checkout in every session, running ones too, and Claude Code asks each open session to turn it on.

## Check your change

```sh
bun test                      # the mod against the program's real engine
bun test --cwd cli            # the program
bunx tsc --noEmit -p cli      # the program's types
cmod check                    # layout, imports, the bundle, Claude Code's validator, types, lint, and tests
```

Both type checks need `.claude-plugin/types/`, which `cmod check` writes when it is missing, so run it before `tsc` in a fresh clone. The program's check needs it too, because `src/protocol.ts` types `modes/Program` on Claude Code's module.

## Where things go

- A message between the mod and the program: `src/protocol.ts`.
- Anything that needs Node, Bun, or the disk: `cli/src/`.
- Anything that needs Claude Code: the permission check, the rules Claude reads, commands, drawing, and other mods: `src/`.
- A new kind of call the mod makes, such as to a new host: a row in the README's "What Modes asks for".
- A new example: `examples/`. The last test in `tests/mod.test.ts` loads it, so it must have no problem.

Write a failing test first, then the change that passes it.

## Release

Bump `version` in `.claude-plugin/plugin.json` and `cli/package.json`, add the release to `CHANGELOG.md`, commit, and push to `main`. The Release workflow sees a version with no tag yet and runs `cmod publish`, which:

- builds the release from the files `package.json` lists, with the hooks module bundled
- builds `claude-modes` for macOS and Linux and attaches each build to the GitHub release `v<version>`
- writes and commits `.claude-plugin/marketplace.json`, which `/plugin marketplace add` reads

`cmod publish --dry-run` builds all of it locally and pushes nothing.
