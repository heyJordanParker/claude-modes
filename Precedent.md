# Precedent

Modes copies a VS Code extension with a language server: https://code.visualstudio.com/api/language-extensions/language-server-extension-guide

- The extension is the Modes mod, in every Claude Code session. It holds the session's state, draws the UI, and answers Claude Code's hooks.
- The language server is the `claude-modes` program. One copy serves every session on the computer, as one server serves every editor window.
- The client library is cmod: the `program` job with `singleInstance` starts the one copy, and the program's `modes/Program` provider answers through `cmod serve`, as the language client carries JSON-RPC.
- Deviation: the program runs the hook scripts only, and holds no session's state <- the mode must come back on `--resume` and follow a fork, which cmod's session state does
- Deviation: `modes/Modes` answers other apps by asking the session's mod, as a language server asks its client with `workspace/configuration` <- Claude Code, Herdr, and the browser draw one session's mode, which only that session's mod holds
