import { messageOf, providers, type Job, type Subscription } from '../../node_modules/@cmodjs/core/mod.js'
import type { RulebookCheck } from '../../types/index.js'
import type { RolesState } from '../state.js'
import { roleNameOf } from '../role-state.js'

export function offRules(state: RolesState, check: RulebookCheck): Readonly<Record<string, 'off'>> | undefined {
  const role = roleNameOf(state, check.task)
  const off = check.rules.filter(({ metadata }) => typeof metadata['role'] === 'string' && metadata['role'] !== role).map(({ id }) => [id, 'off'] as const)
  return off.length === 0 ? undefined : Object.fromEntries(off)
}

export function ruleRoles(): Job<void, RolesState> {
  return ({ mod, announce }) => {
    let listeners: readonly Subscription[] = []
    const listen = async () => {
      const rulebooks = await providers('rulebook/Rules')
      for (const listener of listeners) listener.remove()
      listeners = rulebooks.map((rulebook) =>
        rulebook.beforeCheck((check) => {
          const rules = offRules(mod.state, check)
          return rules === undefined ? undefined : { rules }
        }),
      )
    }
    const logFailure = (step: string) => (error: unknown) => mod.log(`Roles could not ${step}: ${messageOf(error)}`, { level: 'warning' })
    const listFailure = logFailure("list rulebook's providers")
    void listen().catch(listFailure)
    void providers('cmod/Providers')
      .then(([watch]) => watch?.onChange({ interface: 'rulebook/Rules' }, () => listen().catch(listFailure)))
      .catch(logFailure('hear when rulebook starts or stops'))
    announce('the role of each rulebook rule')
  }
}
