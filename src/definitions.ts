import type { AgentInfo, FileMatch, SkillInfo } from '../node_modules/@cmodjs/core/mod.js'
import { basename } from '../node_modules/@cmodjs/core/path.js'
import { modeColors, modeName, type Definitions, type Gate, type HookScripts, type ModeColor, type ModeSpec, type Patterns, type Problem, type Target, type Transition } from './protocol.js'

const targetKeys = ['command', 'read', 'write', 'fetch', 'subagent', 'tool', 'skill'] as const
const modeKeys = new Set(['order', 'color', 'deny', 'ask', 'lasts', 'after'])

export function definitionsOf(scripts: HookScripts, files: readonly FileMatch[], agents: readonly AgentInfo[], skills: readonly SkillInfo[]): Definitions {
  const problems: Problem[] = []
  const found = new Map<string, ModeSpec>()
  for (const file of files) {
    try {
      if (file.error !== undefined) throw new Error(file.error)
      const mode = readModeFile(file)
      found.set(mode.name, mode)
    } catch (error) {
      problems.push({ source: file.path, message: error instanceof Error ? error.message : String(error) })
    }
  }
  const modes = [...found.values()].sort((first, second) => first.order - second.order || first.name.localeCompare(second.name))
  const names = modes.map(({ name }) => name).join(', ') || 'the modes you define'
  for (const mode of modes) {
    for (const transition of mode.after) if (!found.has(transition.enter)) problems.push({ source: mode.source, message: `after enters "${transition.enter}", which no mode file defines.` })
  }
  for (const hook of scripts.hooks) {
    for (const name of hook.modes) if (!found.has(name)) problems.push({ source: hook.source, message: `mode names "${name}", which no mode file defines.` })
  }

  const modesOf = (listed: readonly (AgentInfo | SkillInfo)[]) =>
    Object.fromEntries(
      listed.flatMap((item) => {
        const mode = item.metadata['mode']
        if (mode === undefined) return []
        if (typeof mode !== 'string' || !found.has(mode)) {
          problems.push({ source: item.path ?? item.name, message: `metadata modes.mode: ${JSON.stringify(mode)} names no mode file. Use one of ${names}.` })
          return []
        }
        return [[item.name, mode] as const]
      }),
    )

  return {
    ...scripts,
    modes,
    agentModes: modesOf(agents),
    skillModes: modesOf(skills),
    problems: [...problems, ...scripts.problems],
  }
}

export function readModeFile(file: FileMatch): ModeSpec {
  const name = basename(file.path, '.md')
  if (!modeName.test(name)) throw new Error(`"${name}" is not a mode name. Name the file with 1 to 64 letters, digits, "_", or "-", such as review.md.`)
  const data = file.metadata
  for (const key of Object.keys(data)) if (!modeKeys.has(key)) throw new Error(`metadata modes.${key} is not a mode key. Use ${[...modeKeys].join(', ')}.`)

  const order = data['order']
  if (order !== undefined && typeof order !== 'number') throw new Error('order is not a number. Write a number, such as order: 1.')
  const color = data['color']
  if (color !== undefined && !modeColors.includes(color as ModeColor)) throw new Error(`color is "${String(color)}". Use one of ${modeColors.join(', ')}, as an Agent's color.`)
  const lasts = data['lasts']
  if (lasts !== undefined && lasts !== 'turn') throw new Error(`lasts is "${String(lasts)}". The one value is turn, or leave it out.`)

  return {
    name,
    order: order ?? Number.MAX_SAFE_INTEGER,
    description: file.description ?? '',
    ...(color === undefined ? {} : { color: color as ModeColor }),
    rules: (file.body ?? '').trim(),
    deny: listOf(data['deny'], 'deny').map((rule, index) => gateOf(rule, `deny[${index}]`)),
    ask: listOf(data['ask'], 'ask').map((rule, index) => gateOf(rule, `ask[${index}]`)),
    ...(lasts === undefined ? {} : { lasts }),
    after: listOf(data['after'], 'after').map((rule, index) => transitionOf(rule, `after[${index}]`)),
    source: file.path,
  }
}

function listOf(value: unknown, key: string): Record<string, unknown>[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new Error(`${key} is not a list. Write each rule as an item that starts with "- ".`)
  return value.map((item: unknown, index) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) throw new Error(`${key}[${index}] is not a rule. Write a key such as write: "src/**".`)
    return item as Record<string, unknown>
  })
}

function targetOf(rule: Record<string, unknown>, where: string): Target & { readonly key: (typeof targetKeys)[number] } {
  const keys = targetKeys.filter((key) => rule[key] !== undefined)
  const [key] = keys
  if (key === undefined || keys.length > 1) throw new Error(`${where} names ${keys.length === 0 ? 'no target' : keys.join(' and ')}. Name exactly one of ${targetKeys.join(', ')}.`)
  if (key === 'skill' && !where.startsWith('deny')) throw new Error(`${where} names a skill. Only a deny rule names a Skill.`)
  return { key, [key]: patternsOf(rule[key], `${where}.${key}`) }
}

function patternsOf(value: unknown, where: string): Patterns {
  const patterns = typeof value === 'string' ? [value] : value
  if (!Array.isArray(patterns) || patterns.length === 0 || !patterns.every((item) => typeof item === 'string' && item !== '' && item !== '!')) {
    throw new Error(`${where} is not a pattern. Write one pattern, or a list of them.`)
  }
  if (patterns.every((item: string) => item.startsWith('!'))) throw new Error(`${where} only leaves calls out. Add a pattern without "!" for them to leave out of, such as ["**", "!docs/**"].`)
  return value as Patterns
}

function gateOf(rule: Record<string, unknown>, where: string): Gate {
  const { key, ...target } = targetOf(rule, where)
  for (const field of Object.keys(rule)) {
    if (field !== key && field !== 'reason') throw new Error(`${where} has "${field}". A rule holds one target, and may add reason.`)
  }
  const reason = rule['reason']
  if (reason !== undefined && typeof reason !== 'string') throw new Error(`${where}.reason is not text.`)
  return { ...target, ...(reason === undefined ? {} : { reason }) }
}

function transitionOf(rule: Record<string, unknown>, where: string): Transition {
  const { key, ...target } = targetOf(rule, where)
  for (const field of Object.keys(rule)) {
    if (field !== key && field !== 'enter') throw new Error(`${where} has "${field}". A transition holds one target and enter.`)
  }
  const enter = rule['enter']
  if (typeof enter !== 'string' || !modeName.test(enter)) throw new Error(`${where}.enter is not a mode name.`)
  return { ...target, enter }
}
