import { createCatalog } from '../cli/src/definitions/catalog.ts'
import { createEngine } from '../cli/src/engine.ts'

export { temporaryFolder, writeFiles } from '../cli/tests/fixtures.ts'

export function realProgram(configHome: string) {
  const engine = createEngine(createCatalog(configHome))
  const hooked: string[] = []
  const changes: object[] = []
  return {
    hooked,
    changes,
    provider: {
      name: 'modes/Program',
      mod: 'modes',
      program: 'claude-modes',
      methods: {
        hooks: (projectRoot: string) => engine.hooks(projectRoot),
        hook: (request: Parameters<typeof engine.hook>[0]) => {
          hooked.push(request.event)
          return engine.hook(request)
        },
        changed: (change: object) => void changes.push(change),
      },
    },
  } as const
}

export const modeFiles = {
  'cmods/modes/propose.md': `---
description: plan before you build
metadata:
  modes:
    order: 1
    deny:
      - write: ["**", "!docs/plans/**"]
        reason: Write plans only.
      - command: git commit
      - tool: WebSearch
        reason: Proposals cite the code.
---
You are proposing.
`,
  'cmods/modes/build.md': `---
metadata:
  modes:
    order: 2
    deny:
      - subagent: "*"
      - skill: ["deliver*", "!deliver-notes"]
        reason: Building ships nothing.
---
You are building.
`,
  'cmods/modes/commit.md': `---
metadata:
  modes:
    order: 3
    lasts: turn
    after:
      - command: git commit
        enter: propose
---
Commit, then stop.
`,
}
