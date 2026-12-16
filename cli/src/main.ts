#!/usr/bin/env bun
import packageJson from '../package.json' with { type: 'json' }
import { serve } from './serve.ts'

const [command] = process.argv.slice(2)

if (command === 'serve') await serve()
else if (command === '--version' || command === '-v') console.log(packageJson.version)
else {
  console.error(`claude-roles ${packageJson.version} runs the Roles hook scripts for every Claude Code session on this computer. The Roles mod starts it with: claude-roles serve`)
  process.exit(2)
}
