import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BelowPrompt, Prompt } from '../node_modules/@cmodjs/core/mod.js'
import { claudeCodeOf } from '../node_modules/@cmodjs/core/testing/claude-code.js'
import { testMod } from '../node_modules/@cmodjs/core/testing.js'
import { roles } from '../src/mod.js'
import type { ListedRule } from '../types/index.js'
import { rolesOf } from '../cli/src/roles.ts'
import { roleFiles, realProgram, temporaryFolder, writeFiles } from './program.js'

const rulebook = { name: 'rulebook/Rules', mod: 'rulebook', methods: { rules: () => [] } } as const

type Given = {
  readonly files?: Readonly<Record<string, string>>
  readonly claudeFiles?: Readonly<Record<string, string>>
  readonly defaultRole?: string
  readonly rulebook?: typeof rulebook & { readonly isStarted?: false }
  readonly agentType?: string
  readonly isStarted?: false
  readonly withClaudeCodeUi?: true
}

async function started({ files = {}, claudeFiles = {}, defaultRole, rulebook: rules = rulebook, agentType, isStarted, withClaudeCodeUi }: Given = {}) {
  const home = temporaryFolder()
  const project = temporaryFolder()
  writeFiles(home, files)
  const program = realProgram(home)
  const tested = testMod(roles, {
    projectRoot: project,
    options: defaultRole === undefined ? {} : { defaultRole },
    files: Object.fromEntries(Object.entries({ ...roleFiles, ...claudeFiles }).map(([path, text]) => [`/test/home/.claude/${path}`, text])),
    providers: [rules, program.provider],
    ...(withClaudeCodeUi === undefined ? {} : { dependencies: { 'cmod-claude-code': {} } as never }),
  })
  tested.fakes.session.usage = listing(Object.keys(claudeFiles))
  if (isStarted !== false) {
    await tested.raise.beforeSessionStart({ source: 'startup', ...(agentType === undefined ? {} : { agentType }) })
    await tested.settle()
  }
  return { tested, home, project, hooked: program.hooked, changes: program.changes, rolesApi: rolesOf(tested.providers[1]) }
}

function listing(paths: readonly string[]) {
  const agents = paths.flatMap((path) => /^agents\/(.+)\.md$/.exec(path)?.slice(1) ?? []).map((agentType) => ({ agentType, source: 'userSettings' }))
  const skillFrontmatter = paths.flatMap((path) => /^skills\/([^/]+)\/SKILL\.md$/.exec(path)?.slice(1) ?? []).map((name) => ({ name, source: 'userSettings' }))
  return async () => ({ startedAt: 0, context: { window: 200_000, breakdown: { agents, skills: { skillFrontmatter } } }, rateLimits: [], cost: { usd: 0 } }) as never
}

const check = (tool: string, input: Record<string, unknown>) => ({ tool, input, tool_use_id: `toolu_${tool}` }) as never

const skillCall = (skill: string, agentId?: string) => ({ tool: 'Skill', skill, tool_use_id: `toolu_${skill}`, ...(agentId === undefined ? {} : { agentId }) }) as never

const rule = (id: string, role?: string): ListedRule => ({ id, description: id, severity: 'error', metadata: role === undefined ? {} : { role } })

test('a session starts in the first role, Claude reads its rules, and the widget shows it', async () => {
  const { tested } = await started()

  const context = await tested.fire('prompt.context', { blocks: [] } as never, { blocks: [] } as never)

  expect(JSON.stringify(context)).toContain('Role: propose (plan before you build)\\n\\nYou are proposing.')
  expect(await tested.lines(BelowPrompt)).toEqual(['role  propose'])
})

test('Claude lists the roles in order, with their gates, and the role the session is in', async () => {
  const { tested } = await started()
  await tested.type('/build')

  const listed = await tested.callTool('list_roles', {})

  expect(listed).toEqual({
    result: [
      'The roles, in order. The session is in build.',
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

test("roles entered in a row give Claude the last one's rules once, as a note with the next prompt", async () => {
  const { tested } = await started()
  await tested.fire('prompt.context', { blocks: [] } as never, { blocks: [] } as never)

  await tested.type('/role')
  await tested.type('/role')
  await tested.settle()

  await claudeCodeOf(tested).fire('UserPromptSubmit', { prompt: 'Go on' } as never)
  await claudeCodeOf(tested).fire('UserPromptSubmit', { prompt: 'And again' } as never)

  expect(tested.shown.notes).toEqual(['# Role\nRole: commit\n\nCommit, then stop.'])
})

test('a new session starts in the role the defaultRole option names', async () => {
  const { tested } = await started({ defaultRole: 'build' })

  expect(tested.state.session.roles.main).toBe('build')
})

test('propose refuses an edit in the tree and allows a plan, with the role in the reason', async () => {
  const { tested, project } = await started()

  const edit = await tested.fire('tool.check', check('Write', { file_path: join(project, 'src/app.ts'), content: 'x' }), { decision: 'allow' })
  const plan = await tested.fire('tool.check', check('Write', { file_path: join(project, 'docs/plans/login.md'), content: 'x' }), { decision: 'allow' })
  const commit = await tested.fire('tool.check', check('Bash', { command: 'git commit -m wip' }), { decision: 'allow' })

  expect(edit).toEqual({ decision: 'deny', reason: 'The propose role refuses edits to ** except docs/plans/**. Write plans only.' })
  expect(plan).toEqual({ decision: 'allow' })
  expect(commit).toEqual({ decision: 'deny', reason: 'The propose role refuses git commit.' })
})

test('/role moves to the next role, the hotkey to the one after, and build refuses subagents', async () => {
  const { tested } = await started()

  expect(await tested.type('/role')).toEqual({})
  const listed = await claudeCodeOf(tested).fire('agent.offer', { agent: 'explorer' } as never)
  expect(tested.state.session.roles.main).toBe('build')
  expect(listed).toMatchObject({ isOffered: false })

  await tested.hotkey('cycle')
  expect(tested.state.session.roles.main).toBe('commit')
  expect(await tested.type('/role ship')).toEqual({ text: '/role failed: "ship" is not a role. The roles are propose, build, commit.' })
})

test('each role gets a slash command of its own', async () => {
  const { tested } = await started()

  await tested.type('/build')

  expect(tested.state.session.roles.main).toBe('build')
})

test('a commit in commit role enters propose and tells Claude', async () => {
  const { tested } = await started()
  await tested.type('/role commit')

  const result = await claudeCodeOf(tested).fire('tool.call', { tool: 'Bash', command: 'git commit -m "ship"', tool_use_id: 'toolu_1' } as never, { result: 'committed' } as never)

  expect(JSON.stringify(result)).toContain('The session is now in the propose role.')
  expect(tested.state.session.roles.main).toBe('propose')
})

test('a hook script answers the prompt it names, and a saved change applies to the next one', async () => {
  const { tested, home } = await started({ files: { 'cmods/roles/hooks/remind.ts': "export default { on: 'UserPromptSubmit', run: () => ({ context: 'Reply in English.' }) }\n" } })

  expect(await tested.raise.beforePrompt({ text: 'hi' })).toEqual({ note: 'Reply in English.' })

  writeFiles(home, { 'cmods/roles/hooks/remind.ts': "export default { on: 'UserPromptSubmit', run: () => ({ context: 'Reply in French.' }) }\n" })
  await Bun.sleep(300)

  expect(await tested.raise.beforePrompt({ text: 'hi' })).toEqual({ note: 'Reply in French.' })
})

test('a session starts without waiting on the hook scripts, and the context of a SessionStart script reaches Claude with the first prompt', async () => {
  const { tested } = await started({ isStarted: false, files: { 'cmods/roles/hooks/welcome.ts': "export default { on: 'SessionStart', run: (input) => ({ context: `The session began from ${input.source}.` }) }\n" } })

  expect(await tested.raise.beforeSessionStart({ source: 'fork' })).toBeUndefined()
  expect(await tested.raise.beforePrompt({ text: 'hi' })).toEqual({ note: 'The session began from fork.' })
  expect(await tested.raise.beforePrompt({ text: 'again' })).toBeUndefined()
})

test('a hook script asks before a tool call, and its context reaches Claude with the call', async () => {
  const { tested } = await started({
    files: { 'cmods/roles/hooks/careful.ts': "export default { on: 'PreToolUse', run: (input) => input.tool_name === 'Bash' ? { ask: 'Shell commands need a look.' } : { context: `Reading ${input.files.read[0]}.` } }\n" },
  })
  await tested.add({ type: Prompt, text: 'go' })

  const shell = await tested.fire('tool.check', check('Bash', { command: 'ls' }), { decision: 'allow' })
  await tested.fire('tool.check', check('Read', { file_path: '/work/a.ts' }), { decision: 'allow' })
  const read = await claudeCodeOf(tested).fire('tool.call', { tool: 'Read', input: { file_path: '/work/a.ts' }, tool_use_id: 'toolu_Read' } as never, { result: 'export {}' } as never)

  expect(shell).toEqual({ decision: 'ask', reason: 'Shell commands need a look.' })
  expect(read).toEqual({ result: 'export {}', context: ['<roles_mod>\nReading /work/a.ts.\n</roles_mod>'] })
})

test('a role hides the Skills and Agent types its deny names, and offers the rest, the role in each reason', async () => {
  const { tested } = await started()
  const inPropose = await claudeCodeOf(tested).fire('agent.offer', { agent: 'explorer' } as never)
  await tested.type('/build')

  expect(inPropose).toMatchObject({ isOffered: true })
  expect(await claudeCodeOf(tested).fire('tool.call', skillCall('tools:deliver-release'))).toEqual({ deny: 'The build role refuses the deliver* except deliver-notes Skill. Building ships nothing.' })
  expect(await claudeCodeOf(tested).fire('tool.call', skillCall('deliver-notes'))).not.toHaveProperty('deny')
  expect(await claudeCodeOf(tested).fire('tool.offer', { tool: 'Read' } as never)).toMatchObject({ isOffered: true })
})

test('a role hides the tools its deny names, and a switch that changes them updates the tool list at once', async () => {
  const { tested } = await started()
  const invalidations = () => tested.calls.filter(({ call }) => call === 'ui.invalidate').length
  const inPropose = await claudeCodeOf(tested).fire('tool.offer', { tool: 'WebSearch' } as never)
  const refused = await claudeCodeOf(tested).fire('tool.call', { tool: 'WebSearch', input: { query: 'roles' }, tool_use_id: 'toolu_search' } as never)
  const beforeBuild = invalidations()

  await tested.type('/build')
  await tested.settle()
  const afterBuild = invalidations()
  await tested.type('/commit')
  await tested.settle()

  expect(inPropose).toMatchObject({ isOffered: false })
  expect(refused).toEqual({ deny: 'The propose role refuses the WebSearch tool. Proposals cite the code.' })
  expect(afterBuild).toBeGreaterThan(beforeBuild)
  expect(await claudeCodeOf(tested).fire('tool.offer', { tool: 'WebSearch' } as never)).toMatchObject({ isOffered: true })
  expect(invalidations()).toBe(afterBuild)
})

test('a session whose roles refuse no tool, Skill, or Agent type is never asked about an offer', async () => {
  const noOfferGates = { 'cmods/roles/propose.md': '---\nmetadata:\n  roles:\n    deny:\n      - command: git push\n---\n', 'cmods/roles/build.md': '---\n---\n' }
  const { tested } = await started({ claudeFiles: noOfferGates })
  const heard = tested.calls.flatMap(({ args }) => {
    const [request] = args as [{ readonly method?: string; readonly input?: { readonly subscriptions?: readonly { readonly event: string }[] } }]
    return request?.method === 'cmod:watchBefore' ? [request.input?.subscriptions?.map(({ event }) => event) ?? []] : []
  })

  expect(heard.at(-1)).not.toContain('offer')
  expect(await claudeCodeOf(tested).fire('tool.offer', { tool: 'WebSearch' } as never)).toMatchObject({ isOffered: true })
})

test('a role file that starts refusing a tool mid-session refuses its offer once Roles reads the roles again', async () => {
  const { tested } = await started({ claudeFiles: { 'cmods/roles/propose.md': '---\nmetadata:\n  roles:\n    order: 1\n---\n', 'cmods/roles/build.md': '---\n---\n' } })
  const before = await claudeCodeOf(tested).fire('tool.offer', { tool: 'WebSearch' } as never)

  await tested.fakes.fs.write?.('/test/home/.claude/cmods/roles/propose.md', '---\nmetadata:\n  roles:\n    order: 1\n    deny:\n      - tool: WebSearch\n---\n')
  await tested.callTool('list_roles', {})
  await tested.settle()

  expect(before).toMatchObject({ isOffered: true })
  expect(await claudeCodeOf(tested).fire('tool.offer', { tool: 'WebSearch' } as never)).toMatchObject({ isOffered: false })
})

test('a subagent is offered what its own role allows', async () => {
  const { tested } = await started({ claudeFiles: { 'agents/explorer.md': '---\nmetadata:\n  roles:\n    role: propose\n---\n' }, defaultRole: 'build' })
  const task = await tested.startSubagent({ title: 'Map the code', agentType: 'explorer' })
  await tested.raise.beforePrompt({ text: 'map it' }, { task })

  expect(await claudeCodeOf(tested).fire('tool.call', skillCall('deliver', task))).not.toHaveProperty('deny')
  expect(await claudeCodeOf(tested).fire('tool.call', skillCall('deliver'))).toEqual({ deny: 'The build role refuses the deliver* except deliver-notes Skill. Building ships nothing.' })
})

test('only a deny rule names a Skill', async () => {
  const { tested } = await started({ claudeFiles: { 'cmods/roles/careful.md': '---\nmetadata:\n  roles:\n    ask:\n      - skill: deliver\n---\n' } })

  const listed = (await tested.callTool('list_roles', {})) as { readonly result: string }

  expect(listed.result).toContain('/test/home/.claude/cmods/roles/careful.md: ask[0] names a skill. Only a deny rule names a Skill.')
})

test("a subagent's first prompt gives it the SubagentStart hook scripts' context, with its agent type, and its role", async () => {
  const { tested } = await started({ files: { 'cmods/roles/hooks/brief.ts': "export default { on: 'SubagentStart', run: (input) => ({ context: `You are ${input.agent_type}.` }) }\n" } })
  const task = await tested.startSubagent({ title: 'Map the code', agentType: 'Explore' })

  const first = await tested.raise.beforePrompt({ text: 'map it' }, { task })
  const second = await tested.raise.beforePrompt({ text: 'and the tests' }, { task })

  expect(first).toEqual({ note: 'You are Explore.\n\nRole: propose (plan before you build)\n\nYou are proposing.' })
  expect(second).toBeUndefined()
})

test('a hook script that fails refuses the call, and the Roles view lists the failure', async () => {
  const { tested } = await started({ files: { 'cmods/roles/hooks/vault.ts': "export default { on: 'PreToolUse', run() { throw new Error('the vault is locked') } }\n" } })

  const answer = await tested.fire('tool.check', check('Read', { file_path: '/a' }), { decision: 'allow' })
  await tested.type('/roles')

  expect(answer).toEqual({ decision: 'deny', reason: 'The vault hook failed, so it denies the call: the vault is locked' })
  expect((await tested.shown.view.lines()).join('\n')).toContain('vault.ts: the vault is locked')
})

test('the Roles view lists every role with its gates, transitions, and the starting role', async () => {
  const { tested } = await started()

  await tested.type('/roles')
  const shown = (await tested.shown.view.lines()).join('\n')

  expect(shown).toContain('refuses edits to ** except docs/plans/**')
  expect(shown).toContain('New sessions start in the first role.')
  expect(shown).toContain('enters propose after git commit')
})

test('another mod reads the role, enters one, and fills the role tab', async () => {
  const { tested } = await started()

  expect(await tested.api['current']?.({})).toEqual({ role: 'propose' })
  await tested.api['enter']?.({ role: 'build', by: 'review-mod' })
  await tested.api['showTab']?.({ title: 'Review', markdown: '# Checklist' })
  await tested.type('/roles')

  expect(tested.state.session.roles.main).toBe('build')
  expect((await tested.shown.view.lines()).join('\n')).toContain('Checklist')
})

test("rulebook turns a rule off for an agent outside the rule's role, and leaves it on inside it", async () => {
  const { tested } = await started()
  await tested.type('/role build')
  await tested.api['enter']?.({ role: 'propose', agentId: 'agent-7', by: 'test' })
  const rules = [rule('no-code-while-proposing', 'propose'), rule('no-secrets')]

  const builder = await tested.providers[0].ask('Check', { path: '/work/src/app.ts', session: 'test-session', rules })
  const proposer = await tested.providers[0].ask('Check', { path: '/work/src/app.ts', session: 'test-session', task: 'agent-7', rules })

  expect(builder).toEqual([{ rules: { 'no-code-while-proposing': 'off' } }])
  expect(proposer).toEqual([])
})

test('a rulebook that starts after Roles gets its rules turned off by role', async () => {
  const { tested } = await started({ rulebook: { ...rulebook, isStarted: false } })

  tested.providers[0].start()
  await tested.settle()
  const answers = await tested.providers[0].ask('Check', { path: '/work/src/app.ts', session: 'test-session', rules: [rule('build-only', 'build')] })

  expect(answers).toEqual([{ rules: { 'build-only': 'off' } }])
})

test('a Skill that names a role enters it, typed or called by Claude', async () => {
  const { tested } = await started({
    claudeFiles: {
      'skills/ship/SKILL.md': '---\nmetadata:\n  roles:\n    role: build\n---\nShip it.\n',
      'skills/plan/SKILL.md': '---\nname: plan\nmetadata:\n  roles:\n    role: propose\n---\nPlan it.\n',
    },
  })

  await tested.raise.beforePrompt({ text: '/ship the login page' })
  expect(tested.state.session.roles.main).toBe('build')

  await claudeCodeOf(tested).fire('PostToolUse', { tool_name: 'Skill', tool_input: { skill: 'plan' }, tool_use_id: 'toolu_1', tool_response: 'Plan it.' } as never)
  expect(tested.state.session.roles.main).toBe('propose')
})

test('a Skill whose metadata names no role file is a problem Claude lists', async () => {
  const { tested } = await started({ claudeFiles: { 'skills/ship/SKILL.md': '---\nmetadata:\n  roles:\n    role: shipping\n---\nShip.\n' } })

  const listed = (await tested.callTool('list_roles', {})) as { readonly result: string }

  expect(listed.result).toContain('Problems:\n- /test/home/.claude/skills/ship/SKILL.md: metadata roles.role: \"shipping\" names no role file. Use one of propose, build, commit.')
})

test('a role that lasts a turn returns to the role before it when the turn ends', async () => {
  const { tested } = await started()
  await tested.type('/build')
  await tested.type('/commit')
  await tested.add({ type: Prompt, text: 'Commit it' })

  await tested.raise.beforeTurnEnd({ answer: 'Committed.' })

  expect(tested.state.session.roles.main).toBe('build')
  expect((await tested.api['entries']?.({})) as unknown).toMatchObject({
    entries: [
      { role: 'propose', cause: 'start' },
      { role: 'build', cause: 'command build' },
      { role: 'commit', cause: 'command commit' },
      { role: 'build', cause: 'turn-end' },
    ],
  })
})

test('a session started as an Agent starts in its role, and its subagents run in theirs', async () => {
  const { tested } = await started({ claudeFiles: { 'agents/builder.md': '---\nmetadata:\n  roles:\n    role: build\n---\n', 'agents/explorer.md': '---\nmetadata:\n  roles:\n    role: propose\n---\n' }, agentType: 'builder' })
  const task = await tested.startSubagent({ title: 'Map the code', agentType: 'explorer' })

  const first = await tested.raise.beforePrompt({ text: 'map it' }, { task })

  expect(tested.state.session.roles.main).toBe('build')
  expect(await tested.api['current']?.({ agentId: task })).toEqual({ role: 'propose' })
  expect(first).toEqual({ note: 'Role: propose (plan before you build)\n\nYou are proposing.' })
})

test('an event no hook script listens to in the current role never reaches the program', async () => {
  const { tested, hooked } = await started({ files: { 'cmods/roles/hooks/build-only.ts': "export default { on: 'PreToolUse', role: 'build', run: () => ({ deny: 'Not now.' }) }\n" } })

  const inPropose = await tested.fire('tool.check', check('Read', { file_path: '/a' }), { decision: 'allow' })
  await tested.type('/build')
  const inBuild = await tested.fire('tool.check', check('Read', { file_path: '/a' }), { decision: 'allow' })

  expect(inPropose).toEqual({ decision: 'allow' })
  expect(inBuild).toEqual({ decision: 'deny', reason: 'Not now.' })
  expect(hooked).toHaveLength(1)
})

test('Claude lists each problem in the role files', async () => {
  const { tested } = await started({ claudeFiles: { 'cmods/roles/broken.md': '---\nmetadata:\n  roles:\n    gates: []\n---\n' } })

  const listed = (await tested.callTool('list_roles', {})) as { readonly result: string }

  expect(listed.result).toContain('Problems:\n- /test/home/.claude/cmods/roles/broken.md: metadata roles.gates is not a role key. Use order, color, deny, ask, lasts, after.')
})

test('Claude reads why Roles could not read the hook scripts again, beside the roles it read', async () => {
  const home = temporaryFolder()
  const { provider } = realProgram(home)
  let isStopped = false
  const tested = testMod(roles, {
    projectRoot: temporaryFolder(),
    files: Object.fromEntries(Object.entries(roleFiles).map(([path, text]) => [`/test/home/.claude/${path}`, text])),
    providers: [rulebook, { ...provider, methods: { ...provider.methods, hooks: (projectRoot: string) => (isStopped ? Promise.reject(new Error('claude-roles stopped')) : provider.methods.hooks(projectRoot)) } }],
  })
  await tested.raise.beforeSessionStart({ source: 'startup' })
  await tested.settle()
  isStopped = true
  await tested.callTool('list_roles', {})
  await tested.settle()

  const listed = (await tested.callTool('list_roles', {})) as { readonly result: string }

  expect(listed.result).toContain('- propose: plan before you build')
  expect(listed.result).toContain('Problems:\n- Roles could not read the hook scripts: claude-roles stopped')
})

test('a session whose claude-roles program never answers still reads its roles, starts in its starting role, and refuses what the role refuses', async () => {
  const project = temporaryFolder()
  const tested = testMod(roles, {
    projectRoot: project,
    files: Object.fromEntries(Object.entries(roleFiles).map(([path, text]) => [`/test/home/.claude/${path}`, text])),
    providers: [rulebook, { ...realProgram(temporaryFolder()).provider, methods: { hooks: () => Promise.reject(new Error('claude-roles stopped')), hook: () => Promise.reject(new Error('claude-roles stopped')) } }],
  })
  await tested.raise.beforeSessionStart({ source: 'startup' })
  await tested.raise.beforePrompt({ text: 'Go on' })

  const listed = (await tested.callTool('list_roles', {})) as { readonly result: string }

  expect(tested.state.session.roles.main).toBe('propose')
  expect(listed.result).toContain('Problems:\n- Roles could not read the hook scripts: claude-roles stopped')
  expect(await tested.fire('tool.check', check('Write', { file_path: join(project, 'src/app.ts'), content: 'x' }), { decision: 'allow' })).toEqual({ decision: 'deny', reason: 'The propose role refuses edits to ** except docs/plans/**. Write plans only.' })
})

test('a session saved in a role whose file is gone shows no role and refuses nothing', async () => {
  const { tested, project, rolesApi } = await started()
  tested.state.session.roles = { main: 'locked', agents: {} }

  const edit = await tested.fire('tool.check', check('Write', { file_path: join(project, 'src/app.ts'), content: 'x' }), { decision: 'allow' })

  expect(edit).toEqual({ decision: 'allow' })
  expect(await tested.lines(BelowPrompt)).toEqual([])
  expect((await rolesApi.current('test-session')).role).toBeNull()
})

test('a session with no role yet, such as one Roles was installed into, starts in the starting role at its next prompt', async () => {
  const { tested } = await started({ defaultRole: 'build', isStarted: false })

  await tested.raise.beforePrompt({ text: 'Go on' })

  expect(tested.state.session.roles.main).toBe('build')
})

test('the examples load with no problem, and their hooks answer as the README says', async () => {
  const examples = join(import.meta.dir, '..', 'examples')
  const read = (folder: string, prefix: string) => Object.fromEntries(readdirSync(join(examples, folder)).filter((name) => name.endsWith('.md') || name.endsWith('.ts')).map((name) => [`${prefix}${name}`, readFileSync(join(examples, folder, name), 'utf8')]))
  const { tested } = await started({ files: read('hooks', 'cmods/roles/hooks/'), claudeFiles: { ...read('.', 'cmods/roles/') }, defaultRole: 'developer' })
  await tested.add({ type: Prompt, text: 'go' })

  const listed = (await tested.callTool('list_roles', {})) as { readonly result: string }
  const reset = await tested.fire('tool.check', check('Bash', { command: 'git reset --hard HEAD' }), { decision: 'allow' })
  const status = await tested.fire('tool.check', check('Bash', { command: 'git status' }), { decision: 'allow' })

  expect(listed.result).not.toContain('Problems:')
  const examplesListed = tested.state.project.definitions?.roles.map(({ name }) => name).filter((name) => readdirSync(examples).includes(`${name}.md`))
  expect(examplesListed).toEqual(['architect', 'developer', 'reviewer', 'project-manager', 'orchestrator'])
  expect(tested.state.project.definitions?.hooks.map(({ name }) => name)).toEqual(['no-revert', 'tests-after-edit'])
  expect(reset).toEqual({ decision: 'deny', reason: 'Reverting files throws away work that other agents may share. Fix forward instead.' })
  expect(status).toEqual({ decision: 'allow' })
})

test('another app reads the roles and the role of a session through roles/Roles, and enters and cycles its role', async () => {
  const { tested, project, rolesApi } = await started()

  const view = await rolesApi.roles(project)
  expect(view.roles.map(({ name, order }) => `${order} ${name}`)).toEqual(['1 propose', '2 build', '3 commit'])
  expect(view.roles[0]?.facts).toEqual(['refuses edits to ** except docs/plans/**', 'refuses git commit', 'refuses the WebSearch tool'])
  expect(view.defaultRole).toBe('propose')
  expect(await rolesApi.current('test-session')).toEqual({ role: 'propose', tab: null })

  await rolesApi.enter('test-session', 'commit')
  expect(await tested.lines(BelowPrompt)).toEqual(['role  commit'])
  await rolesApi.cycle('test-session')
  expect((await rolesApi.current('test-session')).role).toBe('propose')
  await expect(rolesApi.enter('test-session', 'ship')).rejects.toThrow('"ship" is not a role. The roles are propose, build, commit.')
  await expect(rolesApi.current('another-session')).rejects.toThrow('Session another-session does not run Roles now.')
})

test('roles/Roles tells a change once a session answers, and for each role entry, each tab, and each read of the role files', async () => {
  const { tested, project, changes, rolesApi } = await started()
  expect(changes).toContainEqual({ session: 'test-session', projectRoot: project })
  changes.length = 0

  await tested.type('/role')
  await tested.fire('cmod.call', { to: 'roles', method: 'showTab', input: { title: 'Plan', markdown: '# Plan' } } as never)
  await tested.settle()

  expect(changes).toEqual([{ session: 'test-session' }, { session: 'test-session' }])
  expect(await rolesApi.current('test-session')).toEqual({ role: 'build', tab: { title: 'Plan', markdown: '# Plan' } })
  await tested.callTool('list_roles', {})
  expect(changes.at(-1)).toEqual({ projectRoot: project })
})

test('while cmod-claude-code runs, it draws the role pill and the Roles view, and the role commands and hotkey stay', async () => {
  const { tested, rolesApi } = await started({ withClaudeCodeUi: true })

  expect(await tested.lines(BelowPrompt)).toEqual([])
  expect(await tested.type('/roles')).toEqual({})
  await tested.hotkey('cycle')
  expect((await rolesApi.current('test-session')).role).toBe('build')
})

test('a session whose claude-roles program starts late reads the roles and enters its starting role before the program starts', async () => {
  const tested = testMod(roles, {
    projectRoot: temporaryFolder(),
    files: Object.fromEntries(Object.entries(roleFiles).map(([path, text]) => [`/test/home/.claude/${path}`, text])),
    providers: [rulebook, { ...realProgram(temporaryFolder()).provider, isStarted: false }],
  })
  await tested.start()
  await tested.raise.beforePrompt({ text: 'Go on' })

  expect(tested.state.project.definitions?.roles.map(({ name }) => name)).toEqual(['propose', 'build', 'commit'])
  expect(tested.state.session.roles.main).toBe('propose')
})

async function savedRoles(claudeFiles: Readonly<Record<string, string>> = {}) {
  const { tested } = await started({ claudeFiles })
  return tested.state.project.definitions
}

function reloaded(claudeFiles: Readonly<Record<string, string>>, definitions: Awaited<ReturnType<typeof savedRoles>>, main?: string) {
  const project = temporaryFolder()
  const never = () => new Promise<never>(() => {})
  const tested = testMod(roles, {
    projectRoot: project,
    state: { project: { definitions }, session: { roles: { main, agents: {} } } },
    files: Object.fromEntries(Object.entries({ ...roleFiles, ...claudeFiles }).map(([path, text]) => [`/test/home/.claude/${path}`, text])),
    providers: [rulebook, { ...realProgram(temporaryFolder()).provider, methods: { hooks: never, hook: never, changed: never } }],
  })
  tested.fakes.session.usage = listing(Object.keys(claudeFiles))
  return { tested, project }
}

test('after a plugin reload, a session in a role refuses what the role refuses on its first call, and its first prompt note names the role, while its claude-roles program never answers', async () => {
  const { tested, project } = reloaded({}, await savedRoles(), 'propose')
  await tested.start()

  const edit = await tested.fire('tool.check', check('Write', { file_path: join(project, 'src/app.ts'), content: 'x' }), { decision: 'allow' })
  const context = await tested.fire('prompt.context', { blocks: [] } as never, { blocks: [] } as never)

  const listed = (await tested.callTool('list_roles', {})) as { readonly result: string }

  expect(edit).toEqual({ decision: 'deny', reason: 'The propose role refuses edits to ** except docs/plans/**. Write plans only.' })
  expect(JSON.stringify(context)).toContain('Role: propose (plan before you build)')
  expect(listed.result).toContain('The session is in propose.')
  expect(await claudeCodeOf(tested).fire('tool.offer', { tool: 'WebSearch' } as never)).toMatchObject({ isOffered: false })
})

test("a session started as an Agent starts in the Agent's role, and refuses what it refuses, while its claude-roles program never answers", async () => {
  const builder = { 'agents/builder.md': '---\nmetadata:\n  roles:\n    role: build\n---\n' }
  const { tested } = reloaded(builder, await savedRoles(builder))

  await tested.raise.beforeSessionStart({ source: 'startup', agentType: 'builder' })
  await tested.raise.beforePrompt({ text: 'Go on' })
  const offered = await claudeCodeOf(tested).fire('agent.offer', { agent: 'explorer' } as never)

  expect(tested.state.session.roles.main).toBe('build')
  expect(offered).toMatchObject({ isOffered: false })
})
