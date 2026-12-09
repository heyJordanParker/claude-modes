import { program } from '../node_modules/@cmodjs/core/jobs/program.js'
import { fs, sessions, type FileMatch, type Mod } from '../node_modules/@cmodjs/core/mod.js'
import { basename, dirname } from '../node_modules/@cmodjs/core/path.js'
import type { Effect, HookRequest, ModeSpec, Problem } from './protocol.js'
import type { ModesState } from './state.js'

export type Connection = {
  hook(event: string, input: Readonly<Record<string, unknown>>, context: HookRequest['context']): Promise<readonly Effect[]>
  refresh(): Promise<void>
}

const agentFiles = ['~/.claude/agents/**/*.md', '.claude/agents/**/*.md']
const skillFiles = ['~/.claude/skills/*/SKILL.md', '.claude/skills/*/SKILL.md']

export function connect(mod: Mod<ModesState>): Connection {
  const claudeModes = mod.use(program({ command: ['claude-modes', 'serve'], singleInstance: true }))
  const provider = () => claudeModes.provider('modes/Program')

  const connection: Connection = {
    async hook(event, input, context) {
      const answer = await (await provider()).hook({ projectRoot: sessions.current.project, event, input, context })
      if (answer.version !== mod.state.memory.definitions?.version) await connection.refresh()
      return answer.effects
    },
    async refresh() {
      const [files, agents, skills] = await Promise.all([(await provider()).definitions(sessions.current.project), fs.find(agentFiles), fs.find(skillFiles)])
      const problems: Problem[] = []
      const modesOf = (found: readonly FileMatch[], nameOf: (path: string) => string) =>
        Object.fromEntries(found.flatMap((file) => {
          if (file.error !== undefined) problems.push({ source: file.path, message: file.error })
          const mode = file.metadata['mode']
          if (mode === undefined) return []
          if (!files.modes.some(({ name }) => name === mode)) {
            problems.push({ source: file.path, message: `metadata modes.mode: ${mode} names no mode file. Use one of ${namesOf(files.modes)}.` })
            return []
          }
          return [[file.name ?? nameOf(file.path), mode] as const]
        }))
      mod.state.memory.definitions = {
        ...files,
        agentModes: modesOf(agents, (path) => basename(path, '.md')),
        skillModes: modesOf(skills, (path) => basename(dirname(path))),
        problems: [...files.problems, ...problems],
      }
      mod.state.memory.failure = ''
    },
  }
  return connection
}

const namesOf = (modes: readonly ModeSpec[]) => modes.map(({ name }) => name).join(', ') || 'the modes you define'
