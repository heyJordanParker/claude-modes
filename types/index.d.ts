export type ModesEntry = {
  readonly mode: string
  readonly agentId?: string
  readonly cause: string
  readonly at: number
}

export type ModesSummary = {
  readonly name: string
  readonly description: string
  readonly order: number
}

export type Modes = {
  current(input: { readonly agentId?: string }): Promise<{ readonly mode: string | null }>
  enter(input: { readonly mode: string; readonly agentId?: string; readonly by: string }): Promise<{ readonly mode: string }>
  modes(input: Record<string, never>): Promise<{ readonly modes: readonly ModesSummary[] }>
  entries(input: Record<string, never>): Promise<{ readonly entries: readonly ModesEntry[] }>
  showTab(input: { readonly title: string; readonly markdown: string }): Promise<Record<string, never>>
  hideTab(input: Record<string, never>): Promise<Record<string, never>>
}

export type ModesView = {
  readonly modes: readonly { readonly name: string; readonly description: string; readonly color?: string; readonly order: number; readonly facts: readonly string[] }[]
  readonly hooks: readonly { readonly name: string; readonly events: readonly string[]; readonly modes: readonly string[] }[]
  readonly problems: readonly { readonly source: string; readonly message: string }[]
  readonly folders: readonly string[]
  readonly defaultMode: string
}

export type ModesSession = {
  readonly mode: string | null
  readonly tab: { readonly title: string; readonly markdown: string } | null
}

export type RuleSeverity = 'error' | 'warn' | 'ask'
export type ListedRule = { readonly id: string; readonly description: string; readonly severity: RuleSeverity; readonly metadata: Readonly<Record<string, unknown>> }
export type RulebookCheck = { readonly path: string; readonly session: string; readonly task?: string; readonly agentType?: string; readonly tool?: string; readonly rules: readonly ListedRule[] }

declare module 'claude-code' {
  interface CmodDependencies {
    modes: Modes
  }
  interface CmodInterfaces {
    'modes/Modes': {
      methods: {
        modes(projectRoot: string): ModesView
        current(session: string): ModesSession
        enter(session: string, mode: string): void
        cycle(session: string): void
      }
      events: { Change: { readonly session?: string; readonly projectRoot?: string } }
    }
    'rulebook/Rules': {
      methods: { rules(folder: string): readonly ListedRule[] }
      events: { Check: RulebookCheck }
    }
  }
}
