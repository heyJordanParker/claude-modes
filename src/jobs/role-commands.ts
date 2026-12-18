import { slashCommand } from '../../node_modules/@cmodjs/core/jobs/slash-command.js'
import { messageOf, type Job } from '../../node_modules/@cmodjs/core/mod.js'
import { enterRole } from '../role-state.js'
import type { Definitions } from '../protocol.js'
import type { RolesState } from '../state.js'

export type RoleCommands = {
  sync(definitions: Definitions): void
}

const ownCommands = new Set(['role', 'roles'])

export function nextRole(definitions: Definitions | null, current: string | undefined): string | undefined {
  const names = definitions?.roles.map(({ name }) => name) ?? []
  const index = current === undefined ? -1 : names.indexOf(current)
  return names[(index + 1) % names.length]
}

export function roleCommands(): Job<RoleCommands, RolesState> {
  return ({ mod, announce }) => {
    const added = new Set<string>()
    announce('a command for each role')

    return {
      sync(definitions) {
        for (const role of definitions.roles) {
          if (added.has(role.name) || ownCommands.has(role.name)) continue
          added.add(role.name)
          try {
            mod.use(
              slashCommand({
                name: role.name,
                description: role.description === '' ? `Switch to the ${role.name} role` : `Switch to the ${role.name} role: ${role.description}`,
                immediate: true,
                reply: async () => {
                  if (!mod.state.project.definitions?.roles.some(({ name }) => name === role.name)) return `/${role.name} no longer applies: its role file is gone.`
                  try {
                    enterRole(mod, role.name, undefined, { kind: 'command', name: role.name })
                    return undefined
                  } catch (error) {
                    return `/${role.name} failed: ${messageOf(error)}`
                  }
                },
              }),
            )
          } catch (error) {
            mod.log(`/${role.name} is not added: ${messageOf(error)}`, { level: 'warning' })
          }
        }
      },
    }
  }
}
