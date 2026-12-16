import { provide, type Provided } from '@cmodjs/core/mod.js'
import { connect } from '@cmodjs/core/rpc.js'
import { createCatalog } from './definitions/catalog.ts'
import { createEngine } from './engine.ts'
import { modesOf } from './modes.ts'
import { configHome } from './paths.ts'

export async function serve(): Promise<void> {
  const engine = createEngine(createCatalog(configHome()))
  await connect()
  let modes: Provided<'modes/Modes'> | undefined = undefined
  const program = provide('modes/Program', {
    hooks: (projectRoot) => engine.hooks(projectRoot),
    hook: (request) => engine.hook(request),
    changed: (change) => modes?.tell('Change', change),
  })
  modes = provide('modes/Modes', modesOf(program))
}
