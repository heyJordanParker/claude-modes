import { afterCall } from '../../node_modules/@cmodjs/core/jobs/context.js'
import type { PermissionRules, Rule } from '../../node_modules/@cmodjs/core/jobs/permissions.js'
import { decidePermission } from '../../node_modules/@cmodjs/core/jobs/permissions/decide-permission.js'
import { messageOf, sessions, type Job, type Offer } from '../../node_modules/@cmodjs/core/mod.js'
import { enterMode, modeNameOf, modeOf } from '../mode-state.js'
import type { Gate, ModeSpec, Patterns, Target } from '../protocol.js'
import type { ModesState } from '../state.js'

const targetKeys = ['command', 'read', 'write', 'fetch', 'subagent', 'tool', 'skill'] as const
const offerKeys = { skill: 'skill', agentType: 'subagent' } as const

export function modeRules(state: ModesState): PermissionRules<ModesState> {
  const modes = state.memory.definitions?.modes ?? []
  const rulesOf = (gates: (mode: ModeSpec) => readonly Gate[], verb: string) =>
    modes.flatMap((mode) =>
      gates(mode).map(({ reason, ...target }): Rule<ModesState> => {
        const inMode = (call: { readonly agentId?: string }, mod: { readonly state: ModesState }) => modeNameOf(mod.state, call.agentId) === mode.name
        return { ...(target as Rule<ModesState>), when: inMode, reason: reasonOf(mode, verb, target, reason) }
      }),
    )
  return { deny: rulesOf(({ deny }) => deny.filter((gate) => !isOffered(gate)), 'refuses'), ask: rulesOf(({ ask }) => ask, 'asks before') }
}

export function modeOffers(): Job<void, ModesState> {
  return (job) => {
    sessions.current.agents.beforeOffer((offer) => {
      const refuse = offerRefusal(job.mod.state, offer)
      return refuse === undefined ? undefined : { refuse }
    })
    job.announce('mode offers')
  }
}

export function offerRefusal(state: ModesState, offer: Pick<Offer, 'task' | 'kind' | 'name'>): string | undefined {
  if (offer.kind === 'tool') return undefined
  const mode = modeOf(state, offer.task)
  const key = offerKeys[offer.kind]
  const gate = mode?.deny.find((denied) => denied[key] !== undefined && matchesName(listOf(denied[key]), offer.name))
  if (mode === undefined || gate === undefined) return undefined
  const { reason, ...target } = gate
  return reasonOf(mode, 'refuses', target, reason)
}

function isOffered(gate: Target): boolean {
  return Object.values(offerKeys).some((key) => gate[key] !== undefined)
}

function reasonOf(mode: ModeSpec, verb: string, target: Target, reason: string | undefined): string {
  return `${mode.name} mode ${verb} ${describe(target)}.${reason === undefined ? '' : ` ${reason}`}`
}

function matchesName(patterns: readonly string[], name: string): boolean {
  const names = [name, name.slice(name.lastIndexOf(':') + 1)]
  const matches = (pattern: string) => {
    const glob = new RegExp(`^${pattern.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`, 'i')
    return names.some((each) => glob.test(each))
  }
  return patterns.some((pattern) => !pattern.startsWith('!') && matches(pattern)) && !patterns.some((pattern) => pattern.startsWith('!') && matches(pattern.slice(1)))
}

export function modeTransitions(): Job<void, ModesState> {
  return (job) => {
    afterCall(
      job,
      async (call, workspace) => {
        const mode = modeOf(job.mod.state, call.agentId)
        for (const { enter, ...target } of mode?.after ?? []) {
          if ((await decidePermission({ deny: [target as Rule<ModesState>] }, call, workspace, job.mod, async (run) => run())) === undefined) continue
          enterMode(job.mod.state, enter, call.agentId, { kind: 'transition', name: `${mode?.name ?? ''} after ${describe(target)}` })
          return [`The session is now in ${enter} mode.`]
        }
        return []
      },
      (error) => [`Modes could not check the mode's transitions: ${messageOf(error)}`],
    )
    job.announce('mode transitions')
  }
}

export function factsOf(mode: ModeSpec): readonly string[] {
  return [
    ...mode.deny.map((gate) => `refuses ${describe(gate)}`),
    ...mode.ask.map((gate) => `asks before ${describe(gate)}`),
    ...(mode.lasts === 'turn' ? ['lasts one turn'] : []),
    ...mode.after.map(({ enter: next, ...target }) => `enters ${next} after ${describe(target)}`),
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
