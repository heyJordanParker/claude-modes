# The API

Another mod calls Modes through cmod's `mod.dependencies`. List Modes in your mod's `.claude-plugin/plugin.json` with the versions you tested, and Claude Code installs it with your mod and turns your mod off with a clear error if an update breaks the range:

```json
"dependencies": ["cmod", { "name": "modes", "version": "^1.0.0" }]
```

Claude Code then lays Modes' types beside your mod's, so each call is typed.

## Methods

| Method | Input | Answer |
| --- | --- | --- |
| `current` | `{ agentId? }` | `{ mode }`: the agent's mode, else the session's, or `null` |
| `enter` | `{ mode, agentId?, by }` | `{ mode }`. `by` names your mod in the session's mode entries. |
| `modes` | `{}` | `{ modes }`: each mode's `name`, `description`, and `order` |
| `entries` | `{}` | `{ entries }`: every mode the session entered, with its cause and time |
| `showTab` | `{ title, markdown }` | `{}`. Fills the Modes view's first tab and shows it. Markdown past 10000 characters is cut. |
| `hideTab` | `{}` | `{}`. Removes the tab. |

`enter` rejects a mode no file defines, naming the modes there are.

## Example

A mod that draws a checklist while the session is in review mode:

```ts
import { defineMod } from '../node_modules/@cmodjs/core/mod.js'

export const review = defineMod({
  name: 'review-checklist',
  setup(mod) {
    mod.on('UserPromptSubmit', async () => {
      const { mode } = await mod.dependencies.modes.current({})
      if (mode === 'review') await mod.dependencies.modes.showTab({ title: 'Review', markdown: '# Checklist\n- [ ] tests pass\n- [ ] docs updated' })
      else await mod.dependencies.modes.hideTab({})
    })
  },
})
```

A UI that needs more than Markdown, such as its own view or a widget, belongs in your mod, which reads the mode through `current`.

## modes/Modes, for an app that draws Modes

An app that draws Modes outside one session's mod, such as cmod-claude-code in Claude Code, Herdr, or the browser, calls the `modes/Modes` interface through cmod's `providers`. The `claude-modes` program provides it for the whole computer, and types it in Modes' `types/index.d.ts`:

| Method | Answer |
| --- | --- |
| `modes(projectRoot)` | each mode's `name`, `description`, `color`, `order`, and `facts`, the hook scripts, the problems, the folders, and the mode new sessions start in |
| `current(session)` | `{ mode, tab }`: the session's mode, or `null`, and the tab `showTab` set, or `null` |
| `enter(session, mode)` | enters the mode, as a press in the Modes view does |
| `cycle(session)` | enters the next mode, as a press on the mode pill does |

`Change { session, projectRoot }` is told once a session's Modes starts answering, so an app that called too early calls again then. `Change { session }` is told when a session's mode or tab changes, and `Change { projectRoot }` when Modes reads a project's mode files again. Each method answers from the mod in a running session, so a session that does not run Modes, or a project no running session is in, rejects with the reason.

While cmod-claude-code runs in a session, Modes adds no Mode widget and no Modes view there, so turning cmod-claude-code on or off in /plugin swaps between the two. `/mode`, `/modes`, and shift+tab stay in Modes.
