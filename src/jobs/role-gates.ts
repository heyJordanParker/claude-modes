import { afterCall } from '../../node_modules/@cmodjs/core/jobs/context.js'
import type { PermissionRules, Rule } from '../../node_modules/@cmodjs/core/jobs/permissions.js'
import { decidePermission } from '../../node_modules/@cmodjs/core/jobs/permissions/decide-permission.js'
import { messageOf, sessions, type Job, type Offer, type Subscription } from '../../node_modules/@cmodjs/core/mod.js'
import { enterRole, roleNameOf, roleOf } from '../role-state.js'
import type { Gate, RoleSpec, Patterns, Target } from '../protocol.js'
import type { RolesState } from '../state.js'

const targetKeys = ['command', 'read', 'write', 'fetch', 'subagent', 'tool', 'skill'] as const
const offerKeys = { tool: 'tool', skill: 'skill', agentType: 'subagent' } as const

export function roleRules(state: RolesState): PermissionRules<RolesState> {
  const roles = state.project.definitions?.roles ?? []
  const rulesOf = (gates: (role: RoleSpec) => readonly Gate[], verb: string) =>
    roles.flatMap((role) =>
      gates(role).map(({ reason, ...target }): Rule<RolesState> => {
        const inRole = (call: { readonly agentId?: string }, mod: { readonly state: RolesState }) => roleNameOf(mod.state, call.agentId) === role.name
        return { ...(target as Rule<RolesState>), when: inRole, reason: reasonOf(role, verb, target, reason) }
      }),
    )
  return { deny: rulesOf(({ deny }) => deny.filter((gate) => !isOffered(gate)), 'refuses'), ask: rulesOf(({ ask }) => ask, 'asks before') }
}

export type RoleOffers = {
  sync(): void
}

export function roleOffers(): Job<RoleOffers, RolesState> {
  return (job) => {
    let heard: Subscription | undefined
    const sync = () => {
      const refusesOffers = job.mod.state.project.definitions?.roles.some(({ deny }) => deny.some(isOffered)) ?? false
      if (refusesOffers && heard === undefined) {
        heard = sessions.current.agents.beforeOffer((offer) => {
          const refuse = offerRefusal(job.mod.state, offer)
          return refuse === undefined ? undefined : { refuse }
        })
      }
      if (!refusesOffers && heard !== undefined) {
        heard.remove()
        heard = undefined
      }
    }
    sync()
    job.announce('role offers')
    return { sync }
  }
}

export function offerRefusal(state: RolesState, offer: Pick<Offer, 'task' | 'kind' | 'name'>): string | undefined {
  const role = roleOf(state, offer.task)
  const key = offerKeys[offer.kind]
  const gate = role?.deny.find((denied) => denied[key] !== undefined && matchesName(listOf(denied[key]), offer.name))
  if (role === undefined || gate === undefined) return undefined
  const { reason, ...target } = gate
  return reasonOf(role, 'refuses', target, reason)
}

function isOffered(gate: Target): boolean {
  return Object.values(offerKeys).some((key) => gate[key] !== undefined)
}

function reasonOf(role: RoleSpec, verb: string, target: Target, reason: string | undefined): string {
  return `The ${role.name} role ${verb} ${describe(target)}.${reason === undefined ? '' : ` ${reason}`}`
}

function matchesName(patterns: readonly string[], name: string): boolean {
  const names = [name, name.slice(name.lastIndexOf(':') + 1)]
  const matches = (pattern: string) => {
    const glob = new RegExp(`^${pattern.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`, 'i')
    return names.some((each) => glob.test(each))
  }
  return patterns.some((pattern) => !pattern.startsWith('!') && matches(pattern)) && !patterns.some((pattern) => pattern.startsWith('!') && matches(pattern.slice(1)))
}

export function roleTransitions(): Job<void, RolesState> {
  return (job) => {
    afterCall(
      job,
      async (call, workspace) => {
        const role = roleOf(job.mod.state, call.agentId)
        for (const { enter, ...target } of role?.after ?? []) {
          if ((await decidePermission({ deny: [target as Rule<RolesState>] }, call, workspace, job.mod, async (run) => run())) === undefined) continue
          enterRole(job.mod, enter, call.agentId, { kind: 'transition', name: `${role?.name ?? ''} after ${describe(target)}` })
          return [`The session is now in the ${enter} role.`]
        }
        return []
      },
      (error) => [`Roles could not check the role's transitions: ${messageOf(error)}`],
    )
    job.announce('role transitions')
  }
}

export function factsOf(role: RoleSpec): readonly string[] {
  return [
    ...role.deny.map((gate) => `refuses ${describe(gate)}`),
    ...role.ask.map((gate) => `asks before ${describe(gate)}`),
    ...(role.lasts === 'turn' ? ['lasts one turn'] : []),
    ...role.after.map(({ enter: next, ...target }) => `enters ${next} after ${describe(target)}`),
  ]
}

export function describe(target: Target): string {
  const key = targetKeys.find((name) => target[name] !== undefined) ?? 'tool'
  const patterns = listOf(target[key] ?? [])
  const kept = patterns.filter((pattern) => !pattern.startsWith('!'))
  const left = patterns.filter((pattern) => pattern.startsWith('!')).map((pattern) => pattern.slice(1))
  const named = `${kept.join(', ')}${left.length === 0 ? '' : ` except ${left.join(', ')}`}`
  if (key === 'command') return kept.includes('*') && left.length === 0 ? 'every shell command' : named
  if (key === 'write') return `edits to ${named}`
  if (key === 'read') return `reads of ${named}`
  if (key === 'fetch') return `fetches of ${named}`
  if (key === 'subagent') return kept.includes('*') && left.length === 0 ? 'every subagent' : `the ${named} subagent`
  if (key === 'skill') return kept.includes('*') && left.length === 0 ? 'every Skill' : `the ${named} Skill`
  return `the ${named} tool`
}

function listOf(patterns: Patterns): readonly string[] {
  return typeof patterns === 'string' ? [patterns] : patterns
}
