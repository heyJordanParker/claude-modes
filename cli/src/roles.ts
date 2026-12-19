import type { RolesSession, RolesView } from '../../types/index.d.ts'

type Program = { ask(event: 'Roles' | 'Current' | 'Enter' | 'Cycle', payload: object, options?: { readonly first?: boolean }): Promise<unknown[]> }

export function rolesOf(program: Program) {
  const answered = async (event: 'Roles' | 'Current', payload: object, missing: string): Promise<unknown> => {
    const [answer] = await program.ask(event, payload, { first: true })
    if (answer === undefined) throw new Error(missing)
    return answer
  }
  const act = async (event: 'Enter' | 'Cycle', payload: { readonly session: string; readonly role?: string }) => {
    const answers = (await program.ask(event, payload)) as readonly { readonly refuse?: string }[]
    if (answers.length === 0) throw new Error(`Session ${payload.session} does not run Roles now.`)
    const refuse = answers.find((answer) => answer.refuse !== undefined)?.refuse
    if (refuse !== undefined) throw new Error(refuse)
  }
  return {
    roles: async (projectRoot: string) => (await answered('Roles', { projectRoot }, `No running session in ${projectRoot} runs Roles.`)) as RolesView,
    current: async (session: string) => (await answered('Current', { session }, `Session ${session} does not run Roles now.`)) as RolesSession,
    enter: (session: string, role: string) => act('Enter', { session, role }),
    cycle: (session: string) => act('Cycle', { session }),
  }
}
