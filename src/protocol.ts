export type Patterns = string | readonly string[]

export type Target = {
  readonly command?: Patterns
  readonly read?: Patterns
  readonly write?: Patterns
  readonly fetch?: Patterns
  readonly subagent?: Patterns
  readonly tool?: Patterns
  readonly skill?: Patterns
}

export type Gate = Target & {
  readonly reason?: string
}

export type Transition = Target & {
  readonly enter: string
}

export const roleColors = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'cyan'] as const

export type RoleColor = (typeof roleColors)[number]

export type RoleSpec = {
  readonly name: string
  readonly order: number
  readonly description: string
  readonly color?: RoleColor
  readonly rules: string
  readonly deny: readonly Gate[]
  readonly ask: readonly Gate[]
  readonly lasts?: 'turn'
  readonly after: readonly Transition[]
  readonly source: string
}

export type HookScript = {
  readonly name: string
  readonly source: string
  readonly events: readonly string[]
  readonly roles: readonly string[]
}

export type Problem = {
  readonly source: string
  readonly message: string
}

export const roleName = /^[A-Za-z0-9_-]{1,64}$/

export type HookScripts = {
  readonly version: number
  readonly hooks: readonly HookScript[]
  readonly problems: readonly Problem[]
  readonly folders: readonly string[]
}

export type Definitions = HookScripts & {
  readonly roles: readonly RoleSpec[]
  readonly agentRoles: Readonly<Record<string, string>>
  readonly skillRoles: Readonly<Record<string, string>>
}

export type RoleState = {
  readonly main: string | undefined
  readonly agents: Readonly<Record<string, string>>
}

export type EntryCause =
  | { readonly kind: 'start' }
  | { readonly kind: 'command'; readonly name: string }
  | { readonly kind: 'skill'; readonly name: string }
  | { readonly kind: 'agent'; readonly name: string }
  | { readonly kind: 'transition'; readonly name: string }
  | { readonly kind: 'turn-end' }
  | { readonly kind: 'hook'; readonly name: string }
  | { readonly kind: 'mod'; readonly name: string }

export type RoleEntry = {
  readonly role: string
  readonly agentId: string | undefined
  readonly cause: EntryCause
  readonly at: number
}

export type Effect =
  | { readonly deny: string }
  | { readonly ask: string }
  | { readonly context: string }
  | { readonly block: string }
  | { readonly enter: string; readonly hook: string }

export type HookRequest = {
  readonly projectRoot: string
  readonly roles: readonly string[]
  readonly event: string
  readonly input: Readonly<Record<string, unknown>>
  readonly context: {
    readonly session: { readonly id: string; readonly projectRoot: string; readonly cwd: string }
    readonly role: string | undefined
    readonly agentId: string | undefined
    readonly commands: readonly (readonly string[])[]
  }
}

export type RolesChange = {
  readonly session?: string
  readonly projectRoot?: string
}

export type HookAnswer = {
  readonly effects: readonly Effect[]
  readonly version: number
}

declare module 'claude-code' {
  interface CmodInterfaces {
    'roles/Program': {
      methods: {
        hooks(projectRoot: string): HookScripts
        hook(request: HookRequest): HookAnswer
        changed(change: RolesChange): void
      }
      events: {
        Roles: { readonly projectRoot: string }
        Current: { readonly session: string }
        Enter: { readonly session: string; readonly role: string }
        Cycle: { readonly session: string }
      }
    }
  }
}

export function rulesOf(role: RoleSpec): string {
  return [`Role: ${role.name}${role.description === '' ? '' : ` (${role.description})`}`, role.rules].filter((part) => part !== '').join('\n\n')
}
