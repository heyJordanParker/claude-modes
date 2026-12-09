#!/usr/bin/env bun
import packageJson from '../package.json' with { type: 'json' }
import { serve } from './serve.ts'

const [command] = process.argv.slice(2)

if (command === 'serve') await serve()
else if (command === '--version' || command === '-v') console.log(packageJson.version)
else {
  console.error(`claude-modes ${packageJson.version} loads the mode files and runs the hook scripts for every Claude Code session on this computer. The Modes mod starts it with: claude-modes serve`)
  process.exit(2)
}
