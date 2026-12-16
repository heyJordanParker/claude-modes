import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BelowPrompt, Prompt } from '../node_modules/@cmodjs/core/mod.js'
import { claudeCodeOf } from '../node_modules/@cmodjs/core/testing/claude-code.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { modes } from '../src/mod.js'
import type { ListedRule } from '../types/index.js'
import { modesOf } from '../cli/src/modes.ts'
import { modeFiles, realProgram, temporaryFolder, writeFiles } from './program.js'

const rulebook = { name: 'rulebook/Rules', mod: 'rulebook', methods: { rules: () => [] } } as const

type Given = {
  readonly files?: Readonly<Record<string, string>>
  readonly claudeFiles?: Readonly<Record<string, string>>
  readonly defaultMode?: string
  readonly rulebook?: typeof rulebook & { readonly isStarted?: false }
  readonly agentType?: string
  readonly isStarted?: false
  readonly withClaudeCodeUi?: true
}

async function started({ files = {}, claudeFiles = {}, defaultMode, rulebook: rules = rulebook, agentType, isStarted, withClaudeCodeUi }: Given = {}) {
  const home = temporaryFolder()
  const project = temporaryFolder()
  writeFiles(home, files)
  const program = realProgram(home)
  const tested = testMod(modes, {
    projectRoot: project,
    options: defaultMode === undefined ? {} : { defaultMode },
    files: Object.fromEntries(Object.entries({ ...modeFiles, ...claudeFiles }).map(([path, text]) => [`/test/home/.claude/${path}`, text])),
    providers: [rules, program.provider],
    ...(withClaudeCodeUi === undefined ? {} : { dependencies: { 'cmod-claude-code': {} } as never }),
  })
  tested.fakes.session.usage = listing(Object.keys(claudeFiles))
  if (isStarted !== false) {
    await tested.raise.beforeSessionStart({ source: 'startup', ...(agentType === undefined ? {} : { agentType }) })
    await tested.settle()
  }
  return { tested, home, project, hooked: program.hooked, changes: program.changes, modesApi: modesOf(tested.providers[1]) }
}

function listing(paths: readonly string[]) {
  const agents = paths.flatMap((path) => /^agents\/(.+)\.md$/.exec(path)?.slice(1) ?? []).map((agentType) => ({ agentType, source: 'userSettings' }))
  const skillFrontmatter = paths.flatMap((path) => /^skills\/([^/]+)\/SKILL\.md$/.exec(path)?.slice(1) ?? []).map((name) => ({ name, source: 'userSettings' }))
  return async () => ({ startedAt: 0, context: { window: 200_000, breakdown: { agents, skills: { skillFrontmatter } } }, rateLimits: [], cost: { usd: 0 } }) as never
}

const check = (tool: string, input: Record<string, unknown>) => ({ tool, input, tool_use_id: `toolu_${tool}` }) as never

const skillCall = (skill: string, agentId?: string) => ({ tool: 'Skill', skill, tool_use_id: `toolu_${skill}`, ...(agentId === undefined ? {} : { agentId }) }) as never

const rule = (id: string, mode?: string): ListedRule => ({ id, description: id, severity: 'error', metadata: mode === undefined ? {} : { mode } })

test('a session starts in the first mode, Claude reads its rules, and the widget shows it', async () => {
  const { tested } = await started()

  const context = await tested.fire('prompt.context', { blocks: [] } as never, { blocks: [] } as never)

  expect(JSON.stringify(context)).toContain('Mode: propose (plan before you build)\\n\\nYou are proposing.')
  expect(await tested.lines(BelowPrompt)).toEqual(['mode  propose'])
})

test('Claude lists the modes in order, with their gates, and the mode the session is in', async () => {
  const { tested } = await started()
  await tested.type('/build')

  const listed = await tested.callTool('list_modes', {})

  expect(listed).toEqual({
    result: [
      'The modes, in order. The session is in build.',
      '- propose: plan before you build',
      '  refuses edits to ** except docs/plans/**',
      '  refuses git commit',
      '  refuses the WebSearch tool',
      '- build (the session is in it)',
      '  refuses every subagent',
      '  refuses the deliver* except deliver-notes Skill',
      '- commit',
      '  lasts one turn',
      '  enters propose after git commit',
    ].join('\n'),
  })
})

test("modes entered in a row give Claude the last one's rules once, as a note with the next prompt", async () => {
  const { tested } = await started()
  await tested.fire('prompt.context', { blocks: [] } as never, { blocks: [] } as never)

  await tested.type('/mode')
  await tested.type('/mode')
  await tested.settle()

  await claudeCodeOf(tested).fire('UserPromptSubmit', { prompt: 'Go on' } as never)
  await claudeCodeOf(tested).fire('UserPromptSubmit', { prompt: 'And again' } as never)

  expect(tested.shown.notes).toEqual(['# Mode\nMode: commit\n\nCommit, then stop.'])
})

test('a new session starts in the mode the defaultMode option names', async () => {
  const { tested } = await started({ defaultMode: 'build' })

  expect(tested.state.session.modes.main).toBe('build')
})

test('propose refuses an edit in the tree and allows a plan, with the mode in the reason', async () => {
  const { tested, project } = await started()

  const edit = await tested.fire('tool.check', check('Write', { file_path: join(project, 'src/app.ts'), content: 'x' }), { decision: 'allow' })
  const plan = await tested.fire('tool.check', check('Write', { file_path: join(project, 'docs/plans/login.md'), content: 'x' }), { decision: 'allow' })
  const commit = await tested.fire('tool.check', check('Bash', { command: 'git commit -m wip' }), { decision: 'allow' })

  expect(edit).toEqual({ decision: 'deny', reason: 'propose mode refuses edits to ** except docs/plans/**. Write plans only.' })
  expect(plan).toEqual({ decision: 'allow' })
  expect(commit).toEqual({ decision: 'deny', reason: 'propose mode refuses git commit.' })
})

test('/mode moves to the next mode, the hotkey to the one after, and build refuses subagents', async () => {
  const { tested } = await started()

  expect(await tested.type('/mode')).toEqual({})
  const listed = await claudeCodeOf(tested).fire('agent.offer', { agent: 'explorer' } as never)
  expect(tested.state.session.modes.main).toBe('build')
  expect(listed).toMatchObject({ isOffered: false })

  await tested.hotkey('cycle')
  expect(tested.state.session.modes.main).toBe('commit')
  expect(await tested.type('/mode ship')).toEqual({ text: '/mode failed: "ship" is not a mode. The modes are propose, build, commit.' })
})

test('each mode gets a slash command of its own', async () => {
  const { tested } = await started()

  await tested.type('/build')

  expect(tested.state.session.modes.main).toBe('build')
})

test('a commit in commit mode enters propose and tells Claude', async () => {
  const { tested } = await started()
  await tested.type('/mode commit')

  const result = await claudeCodeOf(tested).fire('tool.call', { tool: 'Bash', command: 'git commit -m "ship"', tool_use_id: 'toolu_1' } as never, { result: 'committed' } as never)

  expect(JSON.stringify(result)).toContain('The session is now in propose mode.')
  expect(tested.state.session.modes.main).toBe('propose')
})

test('a hook script answers the prompt it names, and a saved change applies to the next one', async () => {
  const { tested, home } = await started({ files: { 'cmods/modes/hooks/remind.ts': "export default { on: 'UserPromptSubmit', run: () => ({ context: 'Reply in English.' }) }\n" } })

  expect(await tested.raise.beforePrompt({ text: 'hi' })).toEqual({ note: 'Reply in English.' })

  writeFiles(home, { 'cmods/modes/hooks/remind.ts': "export default { on: 'UserPromptSubmit', run: () => ({ context: 'Reply in French.' }) }\n" })
  await Bun.sleep(300)

  expect(await tested.raise.beforePrompt({ text: 'hi' })).toEqual({ note: 'Reply in French.' })
})

test('a session starts without waiting on the hook scripts, and the context of a SessionStart script reaches Claude with the first prompt', async () => {
  const { tested } = await started({ isStarted: false, files: { 'cmods/modes/hooks/welcome.ts': "export default { on: 'SessionStart', run: (input) => ({ context: `The session began from ${input.source}.` }) }\n" } })

  expect(await tested.raise.beforeSessionStart({ source: 'fork' })).toBeUndefined()
  expect(await tested.raise.beforePrompt({ text: 'hi' })).toEqual({ note: 'The session began from fork.' })
  expect(await tested.raise.beforePrompt({ text: 'again' })).toBeUndefined()
})

test('a hook script asks before a tool call, and its context reaches Claude with the call', async () => {
  const { tested } = await started({
    files: { 'cmods/modes/hooks/careful.ts': "export default { on: 'PreToolUse', run: (input) => input.tool_name === 'Bash' ? { ask: 'Shell commands need a look.' } : { context: `Reading ${input.files.read[0]}.` } }\n" },
  })
  await tested.add({ type: Prompt, text: 'go' })

  const shell = await tested.fire('tool.check', check('Bash', { command: 'ls' }), { decision: 'allow' })
  await tested.fire('tool.check', check('Read', { file_path: '/work/a.ts' }), { decision: 'allow' })
  const read = await claudeCodeOf(tested).fire('tool.call', { tool: 'Read', input: { file_path: '/work/a.ts' }, tool_use_id: 'toolu_Read' } as never, { result: 'export {}' } as never)

  expect(shell).toEqual({ decision: 'ask', reason: 'Shell commands need a look.' })
  expect(read).toEqual({ result: 'export {}', context: ['<modes_mod>\nReading /work/a.ts.\n</modes_mod>'] })
})

test('a mode hides the Skills and Agent types its deny names, and offers the rest, the mode in each reason', async () => {
  const { tested } = await started()
  const inPropose = await claudeCodeOf(tested).fire('agent.offer', { agent: 'explorer' } as never)
  await tested.type('/build')

  expect(inPropose).toMatchObject({ isOffered: true })
  expect(await claudeCodeOf(tested).fire('tool.call', skillCall('tools:deliver-release'))).toEqual({ deny: 'build mode refuses the deliver* except deliver-notes Skill. Building ships nothing.' })
  expect(await claudeCodeOf(tested).fire('tool.call', skillCall('deliver-notes'))).not.toHaveProperty('deny')
  expect(await claudeCodeOf(tested).fire('tool.offer', { tool: 'Read' } as never)).toMatchObject({ isOffered: true })
})

test('a mode hides the tools its deny names, and a switch that changes them updates the tool list at once', async () => {
  const { tested } = await started()
  const invalidations = () => tested.calls.filter(({ call }) => call === 'ui.invalidate').length
  const inPropose = await claudeCodeOf(tested).fire('tool.offer', { tool: 'WebSearch' } as never)
  const refused = await claudeCodeOf(tested).fire('tool.call', { tool: 'WebSearch', input: { query: 'modes' }, tool_use_id: 'toolu_search' } as never)
  const beforeBuild = invalidations()

  await tested.type('/build')
  await tested.settle()
  const afterBuild = invalidations()
  await tested.type('/commit')
  await tested.settle()

  expect(inPropose).toMatchObject({ isOffered: false })
  expect(refused).toEqual({ deny: 'propose mode refuses the WebSearch tool. Proposals cite the code.' })
  expect(afterBuild).toBeGreaterThan(beforeBuild)
  expect(await claudeCodeOf(tested).fire('tool.offer', { tool: 'WebSearch' } as never)).toMatchObject({ isOffered: true })
  expect(invalidations()).toBe(afterBuild)
})

test('a subagent is offered what its own mode allows', async () => {
  const { tested } = await started({ claudeFiles: { 'agents/explorer.md': '---\nmetadata:\n  modes:\n    mode: propose\n---\n' }, defaultMode: 'build' })
  const task = await tested.startSubagent({ title: 'Map the code', agentType: 'explorer' })
  await tested.raise.beforePrompt({ text: 'map it' }, { task })

  expect(await claudeCodeOf(tested).fire('tool.call', skillCall('deliver', task))).not.toHaveProperty('deny')
  expect(await claudeCodeOf(tested).fire('tool.call', skillCall('deliver'))).toEqual({ deny: 'build mode refuses the deliver* except deliver-notes Skill. Building ships nothing.' })
})

test('only a deny rule names a Skill', async () => {
  const { tested } = await started({ claudeFiles: { 'cmods/modes/careful.md': '---\nmetadata:\n  modes:\n    ask:\n      - skill: deliver\n---\n' } })

  const listed = (await tested.callTool('list_modes', {})) as { readonly result: string }

  expect(listed.result).toContain('/test/home/.claude/cmods/modes/careful.md: ask[0] names a skill. Only a deny rule names a Skill.')
})

test("a subagent's first prompt gives it the SubagentStart hook scripts' context, with its agent type, and its mode", async () => {
  const { tested } = await started({ files: { 'cmods/modes/hooks/brief.ts': "export default { on: 'SubagentStart', run: (input) => ({ context: `You are ${input.agent_type}.` }) }\n" } })
  const task = await tested.startSubagent({ title: 'Map the code', agentType: 'Explore' })

  const first = await tested.raise.beforePrompt({ text: 'map it' }, { task })
  const second = await tested.raise.beforePrompt({ text: 'and the tests' }, { task })

  expect(first).toEqual({ note: 'You are Explore.\n\nMode: propose (plan before you build)\n\nYou are proposing.' })
  expect(second).toBeUndefined()
})

test('a hook script that fails refuses the call, and the Modes view lists the failure', async () => {
  const { tested } = await started({ files: { 'cmods/modes/hooks/vault.ts': "export default { on: 'PreToolUse', run() { throw new Error('the vault is locked') } }\n" } })

  const answer = await tested.fire('tool.check', check('Read', { file_path: '/a' }), { decision: 'allow' })
  await tested.type('/modes')

  expect(answer).toEqual({ decision: 'deny', reason: 'The vault hook failed, so it denies the call: the vault is locked' })
  expect((await tested.shown.view.lines()).join('\n')).toContain('vault.ts: the vault is locked')
})

test('the Modes view lists every mode with its gates, transitions, and the starting mode', async () => {
  const { tested } = await started()

  await tested.type('/modes')
  const shown = (await tested.shown.view.lines()).join('\n')

  expect(shown).toContain('refuses edits to ** except docs/plans/**')
  expect(shown).toContain('New sessions start in the first mode.')
  expect(shown).toContain('enters propose after git commit')
})

test('another mod reads the mode, enters one, and fills the mode tab', async () => {
  const { tested } = await started()

  expect(await tested.api['current']?.({})).toEqual({ mode: 'propose' })
  await tested.api['enter']?.({ mode: 'build', by: 'review-mod' })
  await tested.api['showTab']?.({ title: 'Review', markdown: '# Checklist' })
  await tested.type('/modes')

  expect(tested.state.session.modes.main).toBe('build')
  expect((await tested.shown.view.lines()).join('\n')).toContain('Checklist')
})

test("rulebook turns a rule off for an agent outside the rule's mode, and leaves it on inside it", async () => {
  const { tested } = await started()
  await tested.type('/mode build')
  await tested.api['enter']?.({ mode: 'propose', agentId: 'agent-7', by: 'test' })
  const rules = [rule('no-code-while-proposing', 'propose'), rule('no-secrets')]

  const builder = await tested.providers[0].ask('Check', { path: '/work/src/app.ts', session: 'test-session', rules })
  const proposer = await tested.providers[0].ask('Check', { path: '/work/src/app.ts', session: 'test-session', task: 'agent-7', rules })

  expect(builder).toEqual([{ rules: { 'no-code-while-proposing': 'off' } }])
  expect(proposer).toEqual([])
})

test('a rulebook that starts after Modes gets its rules turned off by mode', async () => {
  const { tested } = await started({ rulebook: { ...rulebook, isStarted: false } })

  tested.providers[0].start()
  await tested.settle()
  const answers = await tested.providers[0].ask('Check', { path: '/work/src/app.ts', session: 'test-session', rules: [rule('build-only', 'build')] })

  expect(answers).toEqual([{ rules: { 'build-only': 'off' } }])
})

test('a Skill that names a mode enters it, typed or called by Claude', async () => {
  const { tested } = await started({
    claudeFiles: {
      'skills/ship/SKILL.md': '---\nmetadata:\n  modes:\n    mode: build\n---\nShip it.\n',
      'skills/plan/SKILL.md': '---\nname: plan\nmetadata:\n  modes:\n    mode: propose\n---\nPlan it.\n',
    },
  })

  await tested.raise.beforePrompt({ text: '/ship the login page' })
  expect(tested.state.session.modes.main).toBe('build')

  await claudeCodeOf(tested).fire('PostToolUse', { tool_name: 'Skill', tool_input: { skill: 'plan' }, tool_use_id: 'toolu_1', tool_response: 'Plan it.' } as never)
  expect(tested.state.session.modes.main).toBe('propose')
})

test('a Skill whose metadata names no mode file is a problem Claude lists', async () => {
  const { tested } = await started({ claudeFiles: { 'skills/ship/SKILL.md': '---\nmetadata:\n  modes:\n    mode: shipping\n---\nShip.\n' } })

  const listed = (await tested.callTool('list_modes', {})) as { readonly result: string }

  expect(listed.result).toContain('Problems:\n- /test/home/.claude/skills/ship/SKILL.md: metadata modes.mode: \"shipping\" names no mode file. Use one of propose, build, commit.')
})

test('a mode that lasts a turn returns to the mode before it when the turn ends', async () => {
  const { tested } = await started()
  await tested.type('/build')
  await tested.type('/commit')
  await tested.add({ type: Prompt, text: 'Commit it' })

  await tested.raise.beforeTurnEnd({ answer: 'Committed.' })

  expect(tested.state.session.modes.main).toBe('build')
  expect((await tested.api['entries']?.({})) as unknown).toMatchObject({
    entries: [
      { mode: 'propose', cause: 'start' },
      { mode: 'build', cause: 'command build' },
      { mode: 'commit', cause: 'command commit' },
      { mode: 'build', cause: 'turn-end' },
    ],
  })
})

test('a session started as an Agent starts in its mode, and its subagents run in theirs', async () => {
  const { tested } = await started({ claudeFiles: { 'agents/builder.md': '---\nmetadata:\n  modes:\n    mode: build\n---\n', 'agents/explorer.md': '---\nmetadata:\n  modes:\n    mode: propose\n---\n' }, agentType: 'builder' })
  const task = await tested.startSubagent({ title: 'Map the code', agentType: 'explorer' })

  const first = await tested.raise.beforePrompt({ text: 'map it' }, { task })

  expect(tested.state.session.modes.main).toBe('build')
  expect(await tested.api['current']?.({ agentId: task })).toEqual({ mode: 'propose' })
  expect(first).toEqual({ note: 'Mode: propose (plan before you build)\n\nYou are proposing.' })
})

test('an event no hook script listens to in the current mode never reaches the program', async () => {
  const { tested, hooked } = await started({ files: { 'cmods/modes/hooks/build-only.ts': "export default { on: 'PreToolUse', mode: 'build', run: () => ({ deny: 'Not now.' }) }\n" } })

  const inPropose = await tested.fire('tool.check', check('Read', { file_path: '/a' }), { decision: 'allow' })
  await tested.type('/build')
  const inBuild = await tested.fire('tool.check', check('Read', { file_path: '/a' }), { decision: 'allow' })

  expect(inPropose).toEqual({ decision: 'allow' })
  expect(inBuild).toEqual({ decision: 'deny', reason: 'Not now.' })
  expect(hooked).toHaveLength(1)
})

test('Claude lists each problem in the mode files', async () => {
  const { tested } = await started({ claudeFiles: { 'cmods/modes/broken.md': '---\nmetadata:\n  modes:\n    gates: []\n---\n' } })

  const listed = (await tested.callTool('list_modes', {})) as { readonly result: string }

  expect(listed.result).toContain('Problems:\n- /test/home/.claude/cmods/modes/broken.md: metadata modes.gates is not a mode key. Use order, color, deny, ask, lasts, after.')
})

test('Claude reads why Modes could not read the modes again, beside the modes it read last', async () => {
  const home = temporaryFolder()
  const { provider } = realProgram(home)
  let isStopped = false
  const tested = testMod(modes, {
    projectRoot: temporaryFolder(),
    files: Object.fromEntries(Object.entries(modeFiles).map(([path, text]) => [`/test/home/.claude/${path}`, text])),
    providers: [rulebook, { ...provider, methods: { ...provider.methods, hooks: (projectRoot: string) => (isStopped ? Promise.reject(new Error('claude-modes stopped')) : provider.methods.hooks(projectRoot)) } }],
  })
  await tested.raise.beforeSessionStart({ source: 'startup' })
  await tested.settle()
  isStopped = true

  const listed = (await tested.callTool('list_modes', {})) as { readonly result: string }

  expect(listed.result).toContain('- propose: plan before you build')
  expect(listed.result).toContain('Problems:\n- Modes could not read the modes: claude-modes stopped')
})

test('Claude reads why Modes could not read the modes when it never read them', async () => {
  const tested = testMod(modes, {
    projectRoot: temporaryFolder(),
    files: {},
    providers: [rulebook, { ...realProgram(temporaryFolder()).provider, methods: { hooks: () => Promise.reject(new Error('claude-modes stopped')), hook: () => Promise.reject(new Error('claude-modes stopped')) } }],
  })

  const listed = (await tested.callTool('list_modes', {})) as { readonly result: string }

  expect(listed.result).toBe(["No modes are defined. A mode is a Markdown file in ~/.claude/cmods/modes/ or a project's .claude/cmods/modes/.", '', 'Problems:', '- Modes could not read the modes: claude-modes stopped'].join('\n'))
})

test('a session with no mode yet, such as one Modes was installed into, starts in the starting mode at its next prompt', async () => {
  const { tested } = await started({ defaultMode: 'build', isStarted: false })

  await tested.raise.beforePrompt({ text: 'Go on' })

  expect(tested.state.session.modes.main).toBe('build')
})

test('the examples load with no problem, and their hooks answer as the README says', async () => {
  const examples = join(import.meta.dir, '..', 'examples')
  const read = (folder: string, prefix: string) => Object.fromEntries(readdirSync(join(examples, folder)).filter((name) => name.endsWith('.md') || name.endsWith('.ts')).map((name) => [`${prefix}${name}`, readFileSync(join(examples, folder, name), 'utf8')]))
  const { tested } = await started({ files: read('hooks', 'cmods/modes/hooks/'), claudeFiles: { ...read('.', 'cmods/modes/') }, defaultMode: 'build' })
  await tested.add({ type: Prompt, text: 'go' })

  const listed = (await tested.callTool('list_modes', {})) as { readonly result: string }
  const reset = await tested.fire('tool.check', check('Bash', { command: 'git reset --hard HEAD' }), { decision: 'allow' })
  const status = await tested.fire('tool.check', check('Bash', { command: 'git status' }), { decision: 'allow' })

  expect(listed.result).not.toContain('Problems:')
  expect(tested.state.memory.definitions?.modes.map(({ name }) => name)).toEqual(['propose', 'build', 'review', 'commit'])
  expect(tested.state.memory.definitions?.hooks.map(({ name }) => name)).toEqual(['no-revert', 'tests-after-edit'])
  expect(reset).toEqual({ decision: 'deny', reason: 'Reverting files throws away work that other agents may share. Fix forward instead.' })
  expect(status).toEqual({ decision: 'allow' })
})

test('another app reads the modes and the mode of a session through modes/Modes, and enters and cycles its mode', async () => {
  const { tested, project, modesApi } = await started()

  const view = await modesApi.modes(project)
  expect(view.modes.map(({ name, order }) => `${order} ${name}`)).toEqual(['1 propose', '2 build', '3 commit'])
  expect(view.modes[0]?.facts).toEqual(['refuses edits to ** except docs/plans/**', 'refuses git commit', 'refuses the WebSearch tool'])
  expect(view.defaultMode).toBe('propose')
  expect(await modesApi.current('test-session')).toEqual({ mode: 'propose', tab: null })

  await modesApi.enter('test-session', 'commit')
  expect(await tested.lines(BelowPrompt)).toEqual(['mode  commit'])
  await modesApi.cycle('test-session')
  expect((await modesApi.current('test-session')).mode).toBe('propose')
  await expect(modesApi.enter('test-session', 'ship')).rejects.toThrow('"ship" is not a mode. The modes are propose, build, commit.')
  await expect(modesApi.current('another-session')).rejects.toThrow('Session another-session does not run Modes now.')
})

test('modes/Modes tells a change once a session answers, and for each mode entry, each tab, and each read of the mode files', async () => {
  const { tested, project, changes, modesApi } = await started()
  expect(changes).toContainEqual({ session: 'test-session', projectRoot: project })
  changes.length = 0

  await tested.type('/mode')
  await tested.fire('cmod.call', { to: 'modes', method: 'showTab', input: { title: 'Plan', markdown: '# Plan' } } as never)
  await tested.settle()

  expect(changes).toEqual([{ session: 'test-session' }, { session: 'test-session' }])
  expect(await modesApi.current('test-session')).toEqual({ mode: 'build', tab: { title: 'Plan', markdown: '# Plan' } })
  await tested.callTool('list_modes', {})
  expect(changes.at(-1)).toEqual({ projectRoot: project })
})

test('while cmod-claude-code runs, it draws the mode pill and the Modes view, and the mode commands and hotkey stay', async () => {
  const { tested, modesApi } = await started({ withClaudeCodeUi: true })

  expect(await tested.lines(BelowPrompt)).toEqual([])
  expect(await tested.type('/modes')).toEqual({})
  await tested.hotkey('cycle')
  expect((await modesApi.current('test-session')).mode).toBe('build')
})
