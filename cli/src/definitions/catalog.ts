import { existsSync, readdirSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import type { HookScripts, Problem } from '../../../src/protocol.ts'
import { writeEditorTypes } from './editor-types.ts'
import { loadScript, scriptExtensions, type LoadedScript } from './scripts.ts'

export type Loaded = {
  readonly hooks: HookScripts
  readonly scripts: readonly LoadedScript[]
}

export type Catalog = {
  load(projectRoot: string): Promise<Loaded>
  readonly version: number
}

export function foldersOf(configHome: string, projectRoot: string): readonly string[] {
  return [join(configHome, 'cmods', 'modes'), join(projectRoot, '.claude', 'cmods', 'modes')]
}

export function createCatalog(configHome: string): Catalog {
  let version = 1
  const cache = new Map<string, { readonly signature: string; readonly loaded: Loaded }>()

  return {
    get version() {
      return version
    },
    async load(projectRoot) {
      const folders = foldersOf(configHome, projectRoot)
      const known = cache.get(projectRoot)
      if (known !== undefined && known.signature === signatureOf(folders)) return known.loaded
      if (known !== undefined) version += 1
      const loaded = await loadAll(folders, version)
      cache.set(projectRoot, { signature: signatureOf(folders), loaded })
      return loaded
    },
  }
}

function signatureOf(folders: readonly string[]): string {
  return folders
    .flatMap((folder) => filesIn(join(folder, 'hooks'), () => true))
    .map((path) => {
      const { mtimeMs, size } = statSync(path)
      return `${path}:${mtimeMs}:${size}`
    })
    .join('\n')
}

async function loadAll(folders: readonly string[], version: number): Promise<Loaded> {
  const problems: Problem[] = []
  const scripts = new Map<string, LoadedScript>()
  const attempt = async (source: string, run: () => unknown) => {
    try {
      await run()
    } catch (error) {
      problems.push({ source, message: error instanceof Error ? error.message : String(error) })
    }
  }
  for (const folder of folders) {
    const hooks = join(folder, 'hooks')
    if (!existsSync(hooks)) continue
    await attempt(hooks, () => writeEditorTypes(hooks))
    for (const path of filesIn(hooks, (name) => scriptExtensions.has(extname(name)) && !name.endsWith('.d.ts'))) {
      await attempt(path, async () => {
        const script = await loadScript(path)
        scripts.set(script.name, script)
      })
    }
  }

  return {
    hooks: {
      version,
      hooks: [...scripts.values()].map(({ name, source, events, modes }) => ({ name, source, events, modes })),
      problems,
      folders,
    },
    scripts: [...scripts.values()],
  }
}

function filesIn(folder: string, accepts: (name: string) => boolean): string[] {
  if (!existsSync(folder)) return []
  return readdirSync(folder, { encoding: 'utf8' })
    .filter((name) => accepts(name) && statSync(join(folder, name)).isFile())
    .sort()
    .map((name) => join(folder, name))
}
