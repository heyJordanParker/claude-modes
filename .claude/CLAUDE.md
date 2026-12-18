# Roles

- The root is the Roles mod, the plugin named `roles`. `cli/` is the `claude-roles` program, one copy for the computer, which cmod runs as a `singleInstance` program.
- `node_modules/@cmodjs/core/docs/` holds the docs of the installed `@cmodjs/core`. Read the doc for the part you change, starting at `index.md`, before mod work.
- `src/protocol.ts` holds every message between the mod and the program. The program imports it as `../../src/protocol.ts`. Nothing in `src/` imports from `cli/`, because the release leaves `cli/` out.
- Mod code in `src/` runs with no Node or Bun. The mod reads the role files with cmod's `fs.find`, and each Agent's and Skill's `roles.role` metadata with `agents.list` and `skills.list`. It owns the role, in cmod's `session` state.
- The program in `cli/` runs in Bun, and loads and runs the hook scripts only. It provides the `roles/Program` interface, typed in `src/protocol.ts`, and the mod calls it through the program job's `provider`. It also provides `roles/Roles` for apps that draw Roles, typed in `types/index.d.ts`, and answers each call by asking the session's mod through `roles/Program`'s events.
- `package.json`'s `cmod` key declares the program, `approve`, and the hotkeys `cmod check` writes from `defineMod`.
- `types/index.d.ts` copies rulebook's `rulebook/Rules` interface, because Roles does not list rulebook as a dependency. A rule's `metadata.role` is Roles' key, and rulebook never reads it.
- cmod lists no `rulebook/Rules` provider during `setup` when rulebook starts after Roles, so `src/jobs/rule-roles.ts` lists rulebook's providers again at each `cmod/Providers` `Change`.
- `tsc` for the mod and for `cli/` needs `.claude-plugin/types/`, which `cmod check` writes when it is missing, so CI runs `cmod check .` first. `tests/tsconfig.json` type-checks the tests, which import the program's engine.
- `bun test` in the root runs the mod against the program's real engine, which `tests/program.ts` hands cmod's test kit as the `roles/Program` provider. `bun test` in `cli/` runs the program's own tests.
- `cmod check` checks the mod. `cmod link` loads this checkout in every Claude Code session, running ones too, and Claude Code asks each open session to turn it on. To try a build in one session, start it with `cmod sessions start --plugin-dir <checkout>`, which also runs that session's own copy of the program.
- `main` is the development branch and `release` the production branch. Validate with `cmod check .`, `bun test`, `bunx tsc --noEmit -p cli`, and `bun test --cwd cli`, then `git pull --rebase` and `git push` to `main`. Only `cmod publish`, in the Release workflow on a version bump, moves `release`.
- `examples/` must load with no problem: the last test in `tests/mod.test.ts` loads every file in it.

@../Precedent.md
