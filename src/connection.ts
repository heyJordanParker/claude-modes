import { program } from '../node_modules/@cmodjs/core/jobs/program.js'
import { agents, fs, messageOf, providers, sessions, skills, type Mod, type Subscription } from '../node_modules/@cmodjs/core/mod.js'
import type { RolesSession, RolesView } from '../types/index.js'
import { definitionsOf } from './definitions.js'
import type { Effect, HookRequest, RolesChange } from './protocol.js'
import type { RolesState } from './state.js'

export type Connection = {
  hook(event: string, input: Readonly<Record<string, unknown>>, context: HookRequest['context']): Promise<readonly Effect[]>
  refresh(): Promise<void>
  onChange(listener: () => unknown): void
  answer(answers: RolesAnswers): void
  changed(change: RolesChange): void
}

export type RolesAnswers = {
  roles(): RolesView
  current(): RolesSession
  enter(role: string): string | undefined
  cycle(): string | undefined
}

const refusal = (failure: string | undefined) => (failure === undefined ? {} : { refuse: failure })

export function connect(mod: Mod<RolesState>): Connection {
  const claudeRoles = mod.use(program({ command: ['claude-roles', 'serve'], singleInstance: true }))
  const provider = () => claudeRoles.provider('roles/Program')
  const folders = () => ['~/.claude/cmods/roles', `${sessions.current.project}/.claude/cmods/roles`]

  const connection: Connection = {
    async hook(event, input, context) {
      const roles = (mod.state.memory.definitions?.roles ?? []).map(({ name }) => name)
      const answer = await (await provider()).hook({ projectRoot: sessions.current.project, roles, event, input, context })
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
          program.beforeRoles({ projectRoot: sessions.current.project }, () => answers.roles()),
          program.beforeCurrent(session, () => answers.current()),
          program.beforeEnter(session, ({ role }) => refusal(answers.enter(role))),
          program.beforeCycle(session, () => refusal(answers.cycle())),
        ]
        await program.changed({ session: sessions.current.id, projectRoot: sessions.current.project })
      }
      const logFailure = (step: string) => (error: unknown) => mod.log(`Roles could not ${step}: ${messageOf(error)}`, { level: 'warning' })
      void listen().catch(logFailure('answer roles/Roles'))
      void providers('cmod/Providers')
        .then(([watch]) => watch?.onChange({ interface: 'roles/Program' }, () => listen().catch(logFailure('answer roles/Roles'))))
        .catch(logFailure('hear when the claude-roles program restarts'))
    },
    changed(change) {
      void provider()
        .then((program) => program.changed(change))
        .catch((error: unknown) => mod.log(`Roles could not tell roles/Roles what changed: ${messageOf(error)}`, { level: 'warning' }))
    },
  }
  return connection
}
