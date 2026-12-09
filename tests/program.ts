import { createCatalog } from '../cli/src/definitions/catalog.ts'
import { createEngine } from '../cli/src/engine.ts'

export { temporaryFolder, writeFiles } from '../cli/tests/fixtures.ts'

export function realProgram(configHome: string) {
  const engine = createEngine(createCatalog(configHome))
  const hooked: string[] = []
  return {
    hooked,
    provider: {
      name: 'modes/Program',
      mod: 'modes',
      program: 'claude-modes',
      methods: {
        definitions: (projectRoot: string) => engine.definitions(projectRoot),
        hook: (request: Parameters<typeof engine.hook>[0]) => {
          hooked.push(request.event)
          return engine.hook(request)
        },
      },
    },
  } as const
}

export const modeFiles = {
  'cmods/modes/propose.md': `---
order: 1
description: plan before you build
deny:
  - write: ["**", "!docs/plans/**"]
    reason: Write plans only.
  - command: git commit
---
You are proposing.
`,
  'cmods/modes/build.md': `---
order: 2
deny:
  - subagent: "*"
---
You are building.
`,
  'cmods/modes/commit.md': `---
order: 3
lasts: turn
after:
  - command: git commit
    enter: propose
---
Commit, then stop.
`,
}
