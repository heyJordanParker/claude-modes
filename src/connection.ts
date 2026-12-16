import { program } from '../node_modules/@cmodjs/core/jobs/program.js'
import { agents, fs, messageOf, providers, sessions, skills, type Mod, type Subscription } from '../node_modules/@cmodjs/core/mod.js'
import type { ModesSession, ModesView } from '../types/index.js'
import { definitionsOf } from './definitions.js'
import type { Effect, HookRequest, ModesChange } from './protocol.js'
import type { ModesState } from './state.js'

export type Connection = {
  hook(event: string, input: Readonly<Record<string, unknown>>, context: HookRequest['context']): Promise<readonly Effect[]>
  refresh(): Promise<void>
  onChange(listener: () => unknown): void
  answer(answers: ModesAnswers): void
  changed(change: ModesChange): void
}

export type ModesAnswers = {
  modes(): ModesView
  current(): ModesSession
  enter(mode: string): string | undefined
  cycle(): string | undefined
}

const refusal = (failure: string | undefined) => (failure === undefined ? {} : { refuse: failure })

export function connect(mod: Mod<ModesState>): Connection {
  const claudeModes = mod.use(program({ command: ['claude-modes', 'serve'], singleInstance: true }))
  const provider = () => claudeModes.provider('modes/Program')
  const folders = () => ['~/.claude/cmods/modes', `${sessions.current.project}/.claude/cmods/modes`]

  const connection: Connection = {
    async hook(event, input, context) {
      const modes = (mod.state.memory.definitions?.modes ?? []).map(({ name }) => name)
      const answer = await (await provider()).hook({ projectRoot: sessions.current.project, modes, event, input, context })
      if (answer.version !== mod.state.memory.definitions?.version) await connection.refresh()
      return answer.effects
    },
    async refresh() {
      const [scripts, files, agentTypes, skillFiles] = await Promise.all([
        (await provider()).hooks(sessions.current.project),
        fs.find(folders().map((folder) => `${folder}/*.md`)),
        agents.list(),
        skills.list(),
      ])
      mod.state.memory.definitions = definitionsOf(scripts, files, agentTypes, skillFiles)
    },
    onChange(listener) {
      let watch = fs.onChange({ path: folders() }, listener)
      sessions.current.onCwdChange(() => {
        watch.remove()
        watch = fs.onChange({ path: folders() }, listener)
        return listener()
      })
      agents.onChange(listener)
      skills.onChange(listener)
    },
    answer(answers) {
      let listeners: readonly Subscription[] = []
      const listen = async () => {
        const program = await provider()
        for (const listener of listeners) listener.remove()
        const session = { session: sessions.current.id }
        listeners = [
          program.beforeModes({ projectRoot: sessions.current.project }, () => answers.modes()),
          program.beforeCurrent(session, () => answers.current()),
          program.beforeEnter(session, ({ mode }) => refusal(answers.enter(mode))),
          program.beforeCycle(session, () => refusal(answers.cycle())),
        ]
        await program.changed({ session: sessions.current.id, projectRoot: sessions.current.project })
      }
      const logFailure = (step: string) => (error: unknown) => mod.log(`Modes could not ${step}: ${messageOf(error)}`, { level: 'warning' })
      void listen().catch(logFailure('answer modes/Modes'))
      void providers('cmod/Providers')
        .then(([watch]) => watch?.onChange({ interface: 'modes/Program' }, () => listen().catch(logFailure('answer modes/Modes'))))
        .catch(logFailure('hear when the claude-modes program restarts'))
    },
    changed(change) {
      void provider()
        .then((program) => program.changed(change))
        .catch((error: unknown) => mod.log(`Modes could not tell modes/Modes what changed: ${messageOf(error)}`, { level: 'warning' }))
    },
  }
  return connection
}
