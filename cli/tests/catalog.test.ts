import { expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createCatalog } from '../src/definitions/catalog.ts'
import { temporaryFolder, writeFiles } from './fixtures.ts'

test('a hook script loads with the SDK, and its folder gets editor types', async () => {
  const home = temporaryFolder()
  writeFiles(home, {
    'cmods/modes/hooks/no-revert.ts': "import { defineHook } from 'claude-modes'\nexport default defineHook({ on: 'PreToolUse', mode: 'propose', run: () => ({ deny: 'No reverts.' }) })\n",
    'cmods/modes/hooks/broken.ts': "export default { on: 'Lunch', run() {} }\n",
  })

  const loaded = await createCatalog(home).load(temporaryFolder())

  expect(loaded.hooks.hooks).toEqual([{ name: 'no-revert', source: join(home, 'cmods/modes/hooks/no-revert.ts'), events: ['PreToolUse'], modes: ['propose'] }])
  expect(loaded.hooks.problems.map(({ message }) => message)).toEqual([expect.stringContaining('on is "Lunch". Name one or more of SessionStart')])
  expect(existsSync(join(home, 'cmods/modes/hooks/claude-modes.d.ts'))).toBe(true)
  expect(existsSync(join(home, 'cmods/modes/hooks/tsconfig.json'))).toBe(true)
})

test('a saved change reaches the next load without a restart', async () => {
  const home = temporaryFolder()
  const project = temporaryFolder()
  writeFiles(home, { 'cmods/modes/hooks/note.ts': "export default { on: 'Stop', run: () => ({ context: 'one' }) }\n" })
  const catalog = createCatalog(home)
  const first = await catalog.load(project)
  expect(await first.scripts[0]?.run({} as never, {} as never)).toEqual({ context: 'one' })
  expect((await catalog.load(project)).hooks.version).toBe(first.hooks.version)

  await Bun.sleep(20)
  writeFiles(home, { 'cmods/modes/hooks/note.ts': "export default { on: 'Stop', run: () => ({ context: 'two' }) }\n" })

  const second = await catalog.load(project)
  expect(second.hooks.version).toBe(first.hooks.version + 1)
  expect(await second.scripts[0]?.run({} as never, {} as never)).toEqual({ context: 'two' })
})
