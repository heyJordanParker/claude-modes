@~/.agents/orchestrator.md

You own orchestration and the Architecture.

# Facts

- claude-roles has no builder agent yet. The orchestrator builds in `~/Developer/claude-roles` on `main`.
- A version bump in `.claude-plugin/plugin.json` and `cli/package.json`, with a `## [<version>]` section in `CHANGELOG.md`, pushed to `main`, starts the Release workflow, whose `cmod publish` tags the release and moves `release`.
- After a release, install it: `claude plugin marketplace update roles`, `claude plugin update roles@roles`, then `cmod setup ~/.claude/plugins/cache/roles/roles/<version>`. `claude plugin list` shows the installed version.
- Prove a release live in a new session: `cmod sessions start "<prompt>" --cwd /tmp/roles-live --agent-type tester`, read it with `cmod sessions read messages` or `cmod terminal screen`, then `cmod sessions end` it. A build from the checkout runs with `--plugin-dir ~/Developer/claude-roles`. tuistory screenshots the role pill.
- The test roles are `locked` and `unlocked`, only in `/tmp/roles-live/.claude/cmods/roles/`, never in `~/.claude/cmods/roles/`. `locked` refuses every write, the `launchpad` Skill, and the WebSearch tool. `/tmp/roles-live/.claude/agents/tester.md` enters `locked`.
- `cmod sessions read hooks <session>` prints each mod's hook time, such as `before:offer roles`.
- Jarvis reviews designs. cmod, cmod-claude-code, rulebook, and dotfiles each have their own orchestrator.
