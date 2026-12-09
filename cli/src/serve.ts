import { provide } from '@cmodjs/core/mod.js'
import { connect } from '@cmodjs/core/rpc.js'
import { createCatalog } from './definitions/catalog.ts'
import { createEngine } from './engine.ts'
import { configHome } from './paths.ts'

export async function serve(): Promise<void> {
  const engine = createEngine(createCatalog(configHome()))
  await connect()
  provide('modes/Program', { definitions: (projectRoot) => engine.definitions(projectRoot), hook: (request) => engine.hook(request) })
}
