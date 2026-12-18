import { messageOf, sessions, type Mod } from '../node_modules/@cmodjs/core/mod.js'
import type { EntryCause, RoleSpec } from './protocol.js'
import type { RolesState } from './state.js'

export type RolesMod = Pick<Mod<RolesState>, 'state' | 'log'>

export function roleNameOf(state: RolesState, agentId: string | undefined): string | undefined {
  const { roles } = state.session
  return (agentId === undefined ? undefined : roles.agents[agentId]) ?? roles.main
}

export function roleOf(state: RolesState, agentId: string | undefined): RoleSpec | undefined {
  const name = roleNameOf(state, agentId)
  return state.project.definitions?.roles.find((role) => role.name === name)
}

const enteredListeners = new WeakMap<RolesMod, () => void>()

export function onRoleEntered(mod: RolesMod, listener: () => void): void {
  enteredListeners.set(mod, listener)
}

export function enterRole(mod: RolesMod, role: string, agentId: string | undefined, cause: EntryCause): void {
  const { state } = mod
  const names = state.project.definitions?.roles.map(({ name }) => name) ?? []
  if (!names.includes(role)) throw new Error(`"${role}" is not a role. The roles are ${names.join(', ') || 'not defined yet'}.`)
  const { roles } = state.session
  const current = agentId === undefined ? roles.main : roles.agents[agentId]
  if (current === role) return
  const deniedTools = (name: string | undefined) => JSON.stringify(state.project.definitions?.roles.find((each) => each.name === name)?.deny.filter(({ tool }) => tool !== undefined) ?? [])
  const before = roleNameOf(state, agentId)
  const changesTools = before !== undefined && deniedTools(before) !== deniedTools(role)
  if (agentId === undefined) {
    state.session.previous = current ?? null
    state.session.roles = { ...roles, main: role }
  } else {
    state.session.roles = { ...roles, agents: { ...roles.agents, [agentId]: role } }
  }
  state.session.entries = [...state.session.entries, { role, agentId, cause, at: Date.now() }]
  enteredListeners.get(mod)?.()
  if (changesTools) void sessions.current.invalidateOffers({ breakPromptCache: true }).catch((error: unknown) => mod.log(`Roles could not update the tools Claude sees in ${role}: ${messageOf(error)}`, { level: 'warning' }))
}

export function skillRoleOf(state: RolesState, skill: string): string | undefined {
  const skillRoles = state.project.definitions?.skillRoles ?? {}
  return skillRoles[skill] ?? skillRoles[skill.slice(skill.lastIndexOf(':') + 1)]
}

export function rulesToTell(state: RolesState, agentId: string, always: boolean): RoleSpec | undefined {
  const own = state.session.roles.agents[agentId]
  if (!always && (own === undefined || state.session.told[agentId] === own)) return undefined
  const role = roleOf(state, agentId)
  if (role !== undefined) state.session.told = { ...state.session.told, [agentId]: role.name }
  return role
}
