import { permissions } from '../node_modules/@cmodjs/core/jobs/permissions.js'
import { prompt } from '../node_modules/@cmodjs/core/jobs/prompt.js'
import { slashCommand } from '../node_modules/@cmodjs/core/jobs/slash-command.js'
import { tool } from '../node_modules/@cmodjs/core/jobs/tool.js'
import { defineMod, messageOf, mods, sessions, type View } from '../node_modules/@cmodjs/core/mod.js'
import { option } from '../node_modules/@cmodjs/core/options.js'
import { resolve } from '../node_modules/@cmodjs/core/path.js'
import { parseShell } from '../node_modules/@cmodjs/core/shell.js'
import { answersOf } from './answers.js'
import { connect } from './connection.js'
import { roleCommands, nextRole } from './jobs/role-commands.js'
import { factsOf, roleOffers, roleRules, roleTransitions } from './jobs/role-gates.js'
import { ruleRoles } from './jobs/rule-roles.js'
import { enterRole, roleNameOf, roleOf, onRoleEntered, rulesToTell, skillRoleOf } from './role-state.js'
import { rulesOf, type EntryCause } from './protocol.js'
import { initialState, type RolesState } from './state.js'
import { rolesView } from './views/roles.js'
import { roleWidget } from './widgets/role.js'
import type { RolesView } from '../types/index.js'

type Fields = Readonly<Record<string, unknown>>

const causeText = (cause: EntryCause) => (cause.kind === 'start' || cause.kind === 'turn-end' ? cause.kind : `${cause.kind} ${cause.name}`)

const commandsOf = (name: string, input: Fields): string[][] => (name === 'Bash' && typeof input['command'] === 'string' ? parseShell(input['command']).commands.map(({ argv }) => argv) : [])

function filesOf(name: string, input: Fields, cwd: string): { readonly read: readonly string[]; readonly changed: readonly string[] } {
  const path = typeof input['file_path'] === 'string' ? [resolve(cwd, input['file_path'])] : typeof input['notebook_path'] === 'string' ? [resolve(cwd, input['notebook_path'])] : []
  if (name === 'Read') return { read: path, changed: [] }
  if (name === 'Edit' || name === 'Write' || name === 'NotebookEdit') return { read: [], changed: path }
  if (name !== 'Bash' || typeof input['command'] !== 'string') return { read: [], changed: [] }
  const { reads, writes } = parseShell(input['command'])
  return { read: reads.map((file) => resolve(cwd, file)), changed: writes.map((file) => resolve(cwd, file)) }
}

function listOfRoles(state: RolesState): string {
  const defined = state.project.definitions?.roles ?? []
  const problems = [...(state.memory.failure === '' ? [] : [`- ${state.memory.failure}`]), ...(state.project.definitions?.problems ?? []).map(({ source, message }) => `- ${source}: ${message}`)]
  const problemLines = problems.length === 0 ? [] : ['', 'Problems:', ...problems]
  if (defined.length === 0) return ['No roles are defined. A role is a Markdown file in ~/.claude/cmods/roles/ or a project\'s .claude/cmods/roles/.', ...problemLines].join('\n')
  const { main, agents } = state.session.roles
  const lines = defined.flatMap((role) => [
    `- ${role.name}${role.description === '' ? '' : `: ${role.description}`}${role.name === main ? ' (the session is in it)' : ''}`,
    ...factsOf(role).map((fact) => `  ${fact}`),
  ])
  const subagents = Object.entries(agents).map(([agent, role]) => `- ${agent} is in ${role}`)
  return [
    `The roles, in order. The session is ${main === undefined ? 'in no role' : `in ${main}`}.`,
    ...lines,
    ...(subagents.length === 0 ? [] : ['', 'Subagents:', ...subagents]),
    ...problemLines,
  ].join('\n')
}

function rolesViewOf(state: RolesState, defaultRole: string): RolesView {
  const definitions = state.project.definitions
  const names = (definitions?.roles ?? []).map(({ name }) => name)
  return {
    roles: (definitions?.roles ?? []).map((role) => ({ name: role.name, description: role.description, ...(role.color === undefined ? {} : { color: role.color }), order: role.order, facts: factsOf(role) })),
    hooks: (definitions?.hooks ?? []).map(({ name, events, roles: names }) => ({ name, events: [...events], roles: [...names] })),
    problems: [...(state.memory.failure === '' ? [] : [{ source: 'roles', message: state.memory.failure }]), ...(definitions?.problems ?? []).map(({ source, message }) => ({ source, message }))],
    folders: [...(definitions?.folders ?? [])],
    defaultRole: names.includes(defaultRole) ? defaultRole : (names[0] ?? ''),
  }
}

export const roles = defineMod({
  name: 'roles',
  state: initialState,
  options: {
    defaultRole: option.text({ title: 'Starting role', description: 'The role a new session starts in. Leave it empty to start in the first role.', default: '' }),
  },
  hotkeys: {
    cycle: { title: 'Switch to the next role', default: 'shift+tab' },
  },

  async setup(mod) {
    const stepsAside = await mods.isLoaded('cmod-claude-code')
    const defaultRole = () => mod.options.defaultRole
    const link = connect(mod)
    const commands = mod.use(roleCommands())
    mod.use(permissions(roleRules))
    const offers = mod.use(roleOffers())
    mod.use(roleTransitions())
    mod.use(ruleRoles())
    mod.use(prompt({ name: 'Role', prompt: (_input, current) => {
      const role = roleOf(current.state, undefined)
      return role === undefined ? undefined : rulesOf(role)
    } }))

    const enter = (role: string, cause: EntryCause): string | undefined => {
      try {
        enterRole(mod, role, undefined, cause)
        return undefined
      } catch (error) {
        return messageOf(error)
      }
    }
    const cycle = (by: string) => {
      const role = nextRole(mod.state.project.definitions, mod.state.session.roles.main)
      if (role === undefined) return 'No roles yet. Add a role file to ~/.claude/cmods/roles/, such as review.md.'
      return enter(role, { kind: 'command', name: by })
    }
    const toastFailure = (role: string, failure: string | undefined) => void (failure === undefined || mod.toast.error(`Roles could not enter ${role}`, { description: failure }))

    const enterFromPanel = (role: string) => enter(role, { kind: 'command', name: 'panel' })
    const cycleFromBand = () => cycle('band')
    let view: View | undefined
    if (!stepsAside) {
      view = mod.views.add(rolesView((role) => toastFailure(role, enterFromPanel(role)), defaultRole))
      mod.widgets.add(roleWidget(() => toastFailure('the next role', cycleFromBand())))
    }
    mod.hotkeys.cycle.onPress(() => toastFailure('the next role', cycle('hotkey')))

    mod.use(
      slashCommand({
        name: 'role',
        description: 'Switch to the next role, or to the role you name',
        argumentHint: '[role]',
        immediate: true,
        reply: ({ args }) => {
          const named = args.trim()
          const failure = named === '' ? cycle('role') : enter(named, { kind: 'command', name: 'role' })
          return failure === undefined ? undefined : `/role failed: ${failure}`
        },
      }),
    )
    mod.use(
      tool({
        name: 'list_roles',
        description: "List Roles' roles in order, with what each refuses, asks about, and enters, the role the session and each subagent is in, and each problem in the role files and hook scripts.",
        isDeferred: true,
        execute: async () => {
          void refresh()
          await rolesRead
          return listOfRoles(mod.state)
        },
      }),
    )
    mod.use(
      slashCommand({
        name: 'roles',
        description: 'Show or hide the Roles view: the roles, the hook scripts, and their problems',
        immediate: true,
        reply: () => view?.toggle({ focus: true }),
      }),
    )

    const syncRoles = () => {
      const { definitions } = mod.state.project
      if (definitions !== null) commands.sync(definitions)
      offers.sync()
    }
    let rolesRead: Promise<unknown> = Promise.resolve()
    const read = async () => {
      const roles = link.readRoles()
      rolesRead = roles.catch(() => undefined)
      try {
        await roles
        syncRoles()
      } catch (error) {
        mod.state.memory.failure = `Roles could not read the roles: ${messageOf(error)}`
        return
      }
      try {
        await link.readScripts()
        mod.state.memory.failure = ''
        link.changed({ projectRoot: sessions.current.project })
      } catch (error) {
        mod.state.memory.failure = `Roles could not read the hook scripts: ${messageOf(error)}`
      }
    }
    let reading: Promise<void> | undefined
    let rereading: Promise<void> | undefined
    const refresh = (): Promise<void> => {
      if (reading === undefined) {
        reading = read().finally(() => {
          reading = undefined
        })
        return reading
      }
      rereading ??= reading.then(() => {
        rereading = undefined
        return refresh()
      })
      return rereading
    }
    const definitionsRead = async () => {
      if (mod.state.project.definitions === null) {
        if (reading === undefined) void refresh()
        await rolesRead
      }
      offers.sync()
    }
    const enterAs = (role: string | undefined, agentId: string | undefined, cause: EntryCause) => {
      if (role !== undefined) enterRole(mod, role, agentId, cause)
    }

    const runHooks = async (name: string, place: { readonly task?: string | undefined; readonly agentType?: string | undefined; readonly cwd?: string | undefined }, fields: Fields, commandLines: readonly (readonly string[])[] = []) => {
      const role = roleNameOf(mod.state, place.task)
      const hooks = mod.state.project.definitions?.hooks ?? []
      if (!hooks.some(({ events, roles: names }) => events.includes(name) && (names.length === 0 || (role !== undefined && names.includes(role))))) return []
      const cwd = place.cwd ?? sessions.current.cwd
      const input = {
        hook_event_name: name,
        session_id: sessions.current.id,
        cwd,
        ...(place.task === undefined ? {} : { agent_id: place.task }),
        ...(place.agentType === undefined ? {} : { agent_type: place.agentType }),
        ...fields,
      }
      const effects = await link.hook(name, input, { session: { id: sessions.current.id, projectRoot: sessions.current.project, cwd }, role, agentId: place.task, commands: commandLines })
      for (const effect of effects) if ('enter' in effect) enterRole(mod, effect.enter, place.task, { kind: 'hook', name: effect.hook })
      return effects
    }
    const toldRules = (agentId: string | undefined, always: boolean) => {
      const role = agentId === undefined ? undefined : rulesToTell(mod.state, agentId, always)
      return role === undefined ? [] : [{ context: rulesOf(role) }]
    }
    const toolFields = (call: { readonly callId?: string | undefined; readonly name: string; readonly input: Fields }, cwd: string) => ({
      tool_name: call.name,
      tool_input: call.input,
      tool_use_id: call.callId ?? '',
      files: filesOf(call.name, call.input, cwd),
    })

    const startRole = (agentType: string | undefined) => {
      const definitions = mod.state.project.definitions
      if (mod.state.session.roles.main !== undefined || definitions === null) return
      const fromAgent = agentType === undefined ? undefined : definitions.agentRoles[agentType]
      const names = definitions.roles.map(({ name }) => name)
      const initial = fromAgent ?? (names.includes(defaultRole()) ? defaultRole() : names[0])
      enterAs(initial, undefined, fromAgent === undefined || agentType === undefined ? { kind: 'start' } : { kind: 'agent', name: agentType })
    }

    let sessionStartNote: Promise<string | undefined> = Promise.resolve(undefined)
    sessions.current.beforeSessionStart((start) => {
      sessionStartNote = (async () => {
        await definitionsRead()
        startRole(start.agentType)
        return answersOf(await runHooks('SessionStart', start, { source: start.source })).note
      })().catch((error: unknown) => {
        mod.log(`The SessionStart hook scripts failed: ${messageOf(error)}`, { level: 'error' })
        return undefined
      })
      return undefined
    })
    sessions.current.onSessionEnd((end) => runHooks('SessionEnd', end, { reason: end.reason }))

    const startedTasks = new Set<string>()
    sessions.current.agents.beforePrompt(async (message) => {
      if (message.task === undefined) {
        await definitionsRead()
        const startNote = await sessionStartNote
        startRole(sessions.current.agentType)
        const skill = /^\/([^\s]+)/.exec(message.text)?.[1]
        if (skill !== undefined) enterAs(skillRoleOf(mod.state, skill), undefined, { kind: 'skill', name: skill })
        const { refuse, note } = answersOf([...(startNote === undefined ? [] : [{ context: startNote }]), ...(await runHooks('UserPromptSubmit', {}, { prompt: message.text }))])
        if (refuse !== undefined) return { refuse }
        sessionStartNote = Promise.resolve(undefined)
        return note === undefined ? undefined : { note }
      }
      if (startedTasks.has(message.task)) return undefined
      startedTasks.add(message.task)
      const agentType = message.agentType
      if (agentType !== undefined) enterAs(mod.state.project.definitions?.agentRoles[agentType], message.task, { kind: 'agent', name: agentType })
      const { note } = answersOf([...(await runHooks('SubagentStart', message, { agent_type: agentType })), ...toldRules(message.task, true)])
      return note === undefined ? undefined : { note }
    })

    sessions.current.beforePermissionCheck(async (check) => {
      const effects = [...(await runHooks('PreToolUse', check, toolFields(check, check.cwd), commandsOf(check.name, check.input))), ...toldRules(check.task, false)]
      const { refuse, ask, note } = answersOf(effects)
      const withNote = note === undefined ? {} : { note }
      return refuse !== undefined ? { refuse, ...withNote } : ask !== undefined ? { ask, ...withNote } : note === undefined ? undefined : { note }
    })
    sessions.current.agents.beforeToolResult(async (result) => {
      const skill = result.name === 'Skill' ? result.input['skill'] : undefined
      if (typeof skill === 'string') enterAs(skillRoleOf(mod.state, skill), result.task, { kind: 'skill', name: skill })
      const outcome = result.isError ? { error: typeof result.output === 'string' ? result.output : JSON.stringify(result.output) } : { tool_response: result.output }
      const event = result.isError ? 'PostToolUseFailure' : 'PostToolUse'
      const effects = [...(await runHooks(event, { task: result.task, cwd: result.cwd }, { ...toolFields(result, result.cwd), ...outcome }, commandsOf(result.name, result.input))), ...toldRules(result.task, false)]
      const { note } = answersOf(effects)
      return note === undefined ? undefined : { note }
    })

    sessions.current.agents.beforeTurnEnd(async (turn) => {
      const { task, agentType } = turn.prompt
      const ending = turn.answer === undefined ? {} : { last_assistant_message: turn.answer }
      if (task !== undefined) {
        const { refuse, note } = answersOf(await runHooks('SubagentStop', turn.prompt, { agent_type: agentType, stop_hook_active: turn.isAfterRefusal === true, ...ending }))
        return refuse !== undefined ? { refuse } : note === undefined ? undefined : { note }
      }
      const { previous } = mod.state.session
      if (roleOf(mod.state, undefined)?.lasts === 'turn' && previous !== null) enterAs(previous, undefined, { kind: 'turn-end' })
      const { refuse, note } = answersOf(await runHooks('Stop', {}, { stop_hook_active: turn.isAfterRefusal === true, ...ending }))
      return refuse !== undefined ? { refuse } : note === undefined ? undefined : { note }
    })
    sessions.current.beforeContextEnd(async () => {
      await runHooks('PreCompact', {}, {})
      return undefined
    })
    sessions.current.onNotification((notification) => runHooks('Notification', notification, { message: notification.text }))
    link.onChange(() => refresh())
    onRoleEntered(mod, () => link.changed({ session: sessions.current.id }))
    link.answer({
      roles: () => rolesViewOf(mod.state, defaultRole()),
      current: () => {
        const { roleTab } = mod.state.memory
        return { role: roleOf(mod.state, undefined)?.name ?? null, tab: roleTab === null ? null : { title: roleTab.title, markdown: roleTab.markdown } }
      },
      enter: enterFromPanel,
      cycle: cycleFromBand,
    })

    void refresh()

    return {
      current: async ({ agentId }: { readonly agentId?: string }) => ({ role: roleNameOf(mod.state, agentId) ?? null }),
      enter: async ({ role, agentId, by }: { readonly role: string; readonly agentId?: string; readonly by: string }) => {
        enterRole(mod, role, agentId, { kind: 'mod', name: by })
        return { role }
      },
      roles: async () => ({ roles: (mod.state.project.definitions?.roles ?? []).map(({ name, description, order }) => ({ name, description, order })) }),
      entries: async () => ({ entries: mod.state.session.entries.map(({ role, agentId, cause, at }) => ({ role, cause: causeText(cause), at, ...(agentId === undefined ? {} : { agentId }) })) }),
      showTab: async ({ title, markdown }: { readonly title: string; readonly markdown: string }) => {
        mod.state.memory.roleTab = { title, markdown }
        mod.state.session.tab = 'role'
        link.changed({ session: sessions.current.id })
        return {}
      },
      hideTab: async () => {
        mod.state.memory.roleTab = null
        link.changed({ session: sessions.current.id })
        return {}
      },
    }
  },
})
