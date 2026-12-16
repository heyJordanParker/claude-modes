import { expect, test } from 'bun:test'
import type { HookRequest } from '../../src/protocol.ts'
import { createCatalog } from '../src/definitions/catalog.ts'
import { createEngine } from '../src/engine.ts'
import { temporaryFolder, writeFiles } from './fixtures.ts'

function setUp(files: Readonly<Record<string, string>> = {}) {
  const home = temporaryFolder()
  const projectRoot = temporaryFolder()
  writeFiles(home, files)
  const engine = createEngine(createCatalog(home))
  const fire = (event: string, role: string | undefined, input: Record<string, unknown> = {}, commands: string[][] = []) => {
    const request: HookRequest = { projectRoot, roles: ['propose', 'build', 'commit'], event, input, context: { session: { id: 'session-1', projectRoot, cwd: '/work/app' }, role, agentId: undefined, commands } }
    return engine.hook(request)
  }
  return { engine, projectRoot, fire }
}

test('a hook script runs only in its roles, and an effect its event cannot take is a problem', async () => {
  const { engine, projectRoot, fire } = setUp({
    'cmods/roles/hooks/no-revert.ts':
      "import { defineHook } from 'claude-roles'\nexport default defineHook({ on: 'PreToolUse', role: 'build', run: (_input, { commands }) => commands.some(([program, verb]) => program === 'git' && verb === 'restore') ? { deny: 'Fix forward.' } : undefined })\n",
    'cmods/roles/hooks/wrong.ts': "export default { on: 'SessionEnd', run: () => ({ deny: 'no' }) }\n",
  })
  const restore = { tool_name: 'Bash', tool_input: { command: 'cd app && git restore src/a.ts' }, tool_use_id: 'toolu_1' }
  const commands = [['cd', 'app'], ['git', 'restore', 'src/a.ts']]

  const inPropose = await fire('PreToolUse', 'propose', restore, commands)
  const inBuild = await fire('PreToolUse', 'build', restore, commands)
  await fire('SessionEnd', 'build')

  expect(inPropose.effects).toEqual([])
  expect(inBuild.effects).toEqual([{ deny: 'Fix forward.' }])
  expect((await engine.hooks(projectRoot)).problems.map(({ message }) => message)).toContain('it answered deny on SessionEnd, which takes no effect.')
})

test('a hook script that throws on PreToolUse denies the call with its error', async () => {
  const { fire } = setUp({ 'cmods/roles/hooks/broken.ts': "export default { on: 'PreToolUse', run() { throw new Error('the token expired') } }\n" })

  const answer = await fire('PreToolUse', 'propose', { tool_name: 'Read', tool_input: {}, tool_use_id: 'toolu_1' })

  expect(answer.effects).toEqual([{ deny: 'The broken hook failed, so it denies the call: the token expired' }])
})

test('a hook script enters a role the mod names, and naming another role is a problem', async () => {
  const { engine, projectRoot, fire } = setUp({
    'cmods/roles/hooks/ship.ts': "export default { on: 'Stop', run: () => ({ enter: 'commit' }) }\n",
    'cmods/roles/hooks/lost.ts': "export default { on: 'Stop', run: () => ({ enter: 'lunch' }) }\n",
  })

  const answer = await fire('Stop', 'build', { stop_hook_active: false })

  expect(answer.effects).toEqual([{ enter: 'commit', hook: 'ship' }])
  expect((await engine.hooks(projectRoot)).problems.map(({ message }) => message)).toContain('"lunch" is not a role. Define it in a role file first.')
  expect(answer.version).toBe((await engine.hooks(projectRoot)).version)
})
