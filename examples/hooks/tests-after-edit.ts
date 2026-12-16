import { defineHook } from 'claude-roles'

export default defineHook({
  on: 'PostToolUse',
  role: 'developer',
  run: (input) =>
    input.files.changed.some((path) => /\.(ts|tsx)$/.test(path))
      ? { context: 'You changed TypeScript. Run the tests before you report the change as done.' }
      : undefined,
})
