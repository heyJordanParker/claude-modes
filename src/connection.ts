import { program } from '../node_modules/@cmodjs/core/jobs/program.js'
import { agents, fs, sessions, skills, type Mod } from '../node_modules/@cmodjs/core/mod.js'
import { definitionsOf } from './definitions.js'
import type { Effect, HookRequest } from './protocol.js'
import type { ModesState } from './state.js'

export type Connection = {
  hook(event: string, input: Readonly<Record<string, unknown>>, context: HookRequest['context']): Promise<readonly Effect[]>
  refresh(): Promise<void>
  onChange(listener: () => unknown): void
}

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
      mod.state.memory.failure = ''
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
  }
  return connection
}
