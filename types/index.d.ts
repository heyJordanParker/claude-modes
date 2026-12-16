export type RolesEntry = {
  readonly role: string
  readonly agentId?: string
  readonly cause: string
  readonly at: number
}

export type RolesSummary = {
  readonly name: string
  readonly description: string
  readonly order: number
}

export type Roles = {
  current(input: { readonly agentId?: string }): Promise<{ readonly role: string | null }>
  enter(input: { readonly role: string; readonly agentId?: string; readonly by: string }): Promise<{ readonly role: string }>
  roles(input: Record<string, never>): Promise<{ readonly roles: readonly RolesSummary[] }>
  entries(input: Record<string, never>): Promise<{ readonly entries: readonly RolesEntry[] }>
  showTab(input: { readonly title: string; readonly markdown: string }): Promise<Record<string, never>>
  hideTab(input: Record<string, never>): Promise<Record<string, never>>
}

export type RolesView = {
  readonly roles: readonly { readonly name: string; readonly description: string; readonly color?: string; readonly order: number; readonly facts: readonly string[] }[]
  readonly hooks: readonly { readonly name: string; readonly events: readonly string[]; readonly roles: readonly string[] }[]
  readonly problems: readonly { readonly source: string; readonly message: string }[]
  readonly folders: readonly string[]
  readonly defaultRole: string
}

export type RolesSession = {
  readonly role: string | null
  readonly tab: { readonly title: string; readonly markdown: string } | null
}

export type RuleSeverity = 'error' | 'warn' | 'ask'
export type ListedRule = { readonly id: string; readonly description: string; readonly severity: RuleSeverity; readonly metadata: Readonly<Record<string, unknown>> }
export type RulebookCheck = { readonly path: string; readonly session: string; readonly task?: string; readonly agentType?: string; readonly tool?: string; readonly rules: readonly ListedRule[] }

declare module 'claude-code' {
  interface CmodDependencies {
    roles: Roles
  }
  interface CmodInterfaces {
    'roles/Roles': {
      methods: {
        roles(projectRoot: string): RolesView
        current(session: string): RolesSession
        enter(session: string, role: string): void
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
