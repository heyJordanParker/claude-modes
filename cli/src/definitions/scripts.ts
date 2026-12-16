import type { Hook, HookEvent } from 'claude-roles'
import { statSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { roleName } from '../../../src/protocol.ts'
import { defineHook, hookEvents } from '../sdk/index.ts'

export type LoadedScript = {
  readonly name: string
  readonly source: string
  readonly events: readonly HookEvent[]
  readonly roles: readonly string[]
  readonly run: Hook['run']
}

let isInstalled = false

export function installSdk(): void {
  if (isInstalled) return
  isInstalled = true
  Bun.plugin({
    name: 'claude-roles',
    setup(build) {
      build.module('claude-roles', () => ({ exports: { defineHook }, loader: 'object' }))
    },
  })
}

export const scriptExtensions = new Set(['.ts', '.js', '.mts', '.mjs'])

export async function loadScript(path: string): Promise<LoadedScript> {
  installSdk()
  const module = (await import(`${path}?v=${statSync(path).mtimeMs}`)) as { readonly default?: unknown }
  const hook = module.default
  if (typeof hook !== 'object' || hook === null) throw new Error('it has no default export. End it with export default defineHook({ on, run }).')
  const { on, role, run } = hook as Record<string, unknown>
  const events = typeof on === 'string' ? [on] : on
  if (!Array.isArray(events) || events.length === 0 || !events.every((event): event is HookEvent => hookEvents.includes(event as HookEvent))) {
    throw new Error(`on is ${JSON.stringify(on)}. Name one or more of ${hookEvents.join(', ')}.`)
  }
  const roles = role === undefined ? [] : typeof role === 'string' ? [role] : role
  if (!Array.isArray(roles) || !roles.every((name) => typeof name === 'string' && roleName.test(name))) throw new Error(`role is ${JSON.stringify(role)}. Name a role, or a list of them.`)
  if (typeof run !== 'function') throw new Error('run is not a function.')
  return { name: basename(path, extname(path)), source: path, events, roles: roles as string[], run: run as Hook['run'] }
}
