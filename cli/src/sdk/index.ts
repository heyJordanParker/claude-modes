import type { Hook, HookEvent } from 'claude-roles'

export const hookEvents: readonly HookEvent[] = [
  'SessionStart',
  'SessionEnd',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PostToolUseFailure',
  'Stop',
  'SubagentStart',
  'SubagentStop',
  'PreCompact',
  'Notification',
]

export function defineHook<E extends HookEvent>(hook: Hook<E>): Hook<E> {
  return hook
}
