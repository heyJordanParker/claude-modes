# Precedent

Roles copies a VS Code extension with a language server: https://code.visualstudio.com/api/language-extensions/language-server-extension-guide

- The extension is the Roles mod, in every Claude Code session. It holds the session's state, draws the UI, and answers Claude Code's hooks.
- The language server is the `claude-roles` program. One copy serves every session on the computer, as one server serves every editor window.
- The client library is cmod: the `program` job with `singleInstance` starts the one copy, and the program's `roles/Program` provider answers through `cmod serve`, as the language client carries JSON-RPC.
- Deviation: the program runs the hook scripts only, and holds no session's state <- the role must come back on `--resume` and follow a fork, which cmod's session state does
- Deviation: `roles/Roles` answers other apps by asking the session's mod, as a language server asks its client with `workspace/configuration` <- Claude Code, Herdr, and the browser draw one session's role, which only that session's mod holds
