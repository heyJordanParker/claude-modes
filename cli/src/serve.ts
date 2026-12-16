import { provide, type Provided } from '@cmodjs/core/mod.js'
import { connect } from '@cmodjs/core/rpc.js'
import { createCatalog } from './definitions/catalog.ts'
import { createEngine } from './engine.ts'
import { rolesOf } from './roles.ts'
import { configHome } from './paths.ts'

export async function serve(): Promise<void> {
  const engine = createEngine(createCatalog(configHome()))
  await connect()
  let roles: Provided<'roles/Roles'> | undefined = undefined
  const program = provide('roles/Program', {
    hooks: (projectRoot) => engine.hooks(projectRoot),
    hook: (request) => engine.hook(request),
    changed: (change) => roles?.tell('Change', change),
  })
  roles = provide('roles/Roles', rolesOf(program))
}
