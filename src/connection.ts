import { program } from '../node_modules/@cmodjs/core/jobs/program.js'
import { agents, fs, messageOf, providers, sessions, skills, type AgentInfo, type FileMatch, type Mod, type SkillInfo, type Subscription } from '../node_modules/@cmodjs/core/mod.js'
import type { RolesSession, RolesView } from '../types/index.js'
import { definitionsOf } from './definitions.js'
import type { Definitions, Effect, HookRequest, HookScripts, RolesChange } from './protocol.js'
import type { RolesState } from './state.js'

export type Connection = {
  hook(event: string, input: Readonly<Record<string, unknown>>, context: HookRequest['context']): Promise<readonly Effect[]>
  readRoles(): Promise<void>
  readScripts(): Promise<void>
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
  let read: { readonly files: readonly FileMatch[]; readonly agentTypes: readonly AgentInfo[]; readonly skillFiles: readonly SkillInfo[] } | undefined
  const save = (definitions: Definitions) => {
    if (JSON.stringify(definitions) !== JSON.stringify(mod.state.project.definitions)) mod.state.project.definitions = definitions
  }

  const connection: Connection = {
    async hook(event, input, context) {
      const roles = (mod.state.project.definitions?.roles ?? []).map(({ name }) => name)
      const answer = await (await provider()).hook({ projectRoot: sessions.current.project, roles, event, input, context })
      if (answer.version !== mod.state.project.definitions?.version) await connection.readScripts()
      return answer.effects
    },
    async readRoles() {
      const [files, agentTypes, skillFiles] = await Promise.all([fs.find(folders().map((folder) => `${folder}/*.md`)), agents.list(), skills.list()])
      read = { files, agentTypes, skillFiles }
      save(definitionsOf(scriptsOf(mod.state.project.definitions), files, agentTypes, skillFiles))
    },
    async readScripts() {
      if (read === undefined) await connection.readRoles()
      const scripts = await (await provider()).hooks(sessions.current.project)
      const { files, agentTypes, skillFiles } = read ?? { files: [], agentTypes: [], skillFiles: [] }
      save(definitionsOf(scripts, files, agentTypes, skillFiles))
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

function scriptsOf(definitions: Definitions | null): HookScripts {
  if (definitions === null) return { version: 0, hooks: [], problems: [], folders: [] }
  const { version, hooks, folders } = definitions
  return { version, hooks, problems: [], folders }
}
