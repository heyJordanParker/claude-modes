import type { ModesSession, ModesView } from '../../types/index.d.ts'

type Program = { ask(event: 'Modes' | 'Current' | 'Enter' | 'Cycle', payload: object): Promise<unknown[]> }

export function modesOf(program: Program) {
  const answered = async (event: 'Modes' | 'Current', payload: object, missing: string): Promise<unknown> => {
    const [answer] = await program.ask(event, payload)
    if (answer === undefined) throw new Error(missing)
    return answer
  }
  const act = async (event: 'Enter' | 'Cycle', payload: { readonly session: string; readonly mode?: string }) => {
    const answers = (await program.ask(event, payload)) as readonly { readonly refuse?: string }[]
    if (answers.length === 0) throw new Error(`Session ${payload.session} does not run Modes now.`)
    const refuse = answers.find((answer) => answer.refuse !== undefined)?.refuse
    if (refuse !== undefined) throw new Error(refuse)
  }
  return {
    modes: async (projectRoot: string) => (await answered('Modes', { projectRoot }, `No running session in ${projectRoot} runs Modes.`)) as ModesView,
    current: async (session: string) => (await answered('Current', { session }, `Session ${session} does not run Modes now.`)) as ModesSession,
    enter: (session: string, mode: string) => act('Enter', { session, mode }),
    cycle: (session: string) => act('Cycle', { session }),
  }
}
