# Precedent

Modes copies a VS Code extension with a language server: https://code.visualstudio.com/api/language-extensions/language-server-extension-guide

- The extension is the Modes mod, in every Claude Code session. It holds the session's state, draws the UI, and answers Claude Code's hooks.
- The language server is the `claude-modes` program. One copy serves every session on the computer, as one server serves every editor window.
- The client library is cmod: the `program` job with `singleInstance` starts the one copy, and the program's `modes/Program` provider answers through `cmod serve`, as the language client carries JSON-RPC.
- Deviation: the program loads files and runs code only, and holds no session's state <- the mode must come back on `--resume` and follow a fork, which cmod's session state does
- Deviation: until cmod answers a mod's calls inside a session, each session starts its own `claude-modes` over HTTP with a per-session token <- 1.4.0's shared copy left new sessions with no modes, because cmod 17.2.1 never answered the mod's `provider('modes/Program')`
