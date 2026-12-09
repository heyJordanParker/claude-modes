# Modes

- The root is the Modes mod, the plugin named `modes`. `cli/` is the `claude-modes` program, one copy for the computer, which cmod runs as a `singleInstance` program.
- `node_modules/@cmodjs/core/docs/` holds the docs of the installed `@cmodjs/core`. Read the doc for the part you change, starting at `index.md`, before mod work.
- `src/protocol.ts` holds every message between the mod and the program. The program imports it as `../../src/protocol.ts`. Nothing in `src/` imports from `cli/`, because the release leaves `cli/` out.
- Mod code in `src/` runs with no Node or Bun. The program in `cli/` runs in Bun, and owns the definition files and hook scripts. The mod owns the mode, in cmod's `session` state.
- The program provides the `modes/Program` interface, typed in `src/protocol.ts`, and the mod calls it through the program job's `provider`. The mod reads each Agent's and Skill's `modes.mode` metadata itself with cmod's `fs.find`.
- `package.json`'s `cmod` key declares the program, `approve`, and the hotkeys `cmod check` writes from `defineMod`.
- `types/index.d.ts` copies rulebook's `rulebook/Rules` interface, because Modes does not list rulebook as a dependency. A rule's `metadata.mode` is Modes' key, and rulebook never reads it.
- cmod lists no `rulebook/Rules` provider during `setup` when rulebook starts after Modes, so `src/jobs/rule-modes.ts` lists rulebook's providers again at each `cmod/Providers` `Change`.
- `tsc` for the mod and for `cli/` needs `.claude-plugin/types/`, which `cmod check` writes when it is missing, so CI runs `cmod check .` first. `tests/tsconfig.json` type-checks the tests, which import the program's engine.
- `bun test` in the root runs the mod against the program's real engine, which `tests/program.ts` hands cmod's test kit as the `modes/Program` provider. `bun test` in `cli/` runs the program's own tests.
- `cmod check` checks the mod. `cmod link` loads this checkout in new Claude Code sessions and builds `claude-modes` into cmod's programs folder.
- `examples/` must load with no problem: `cli/tests/examples.test.ts` loads every file in it.

@../Precedent.md
