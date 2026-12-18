import type { Definitions, RoleEntry, RoleState } from './protocol.js'

export type Tab = 'role' | 'settings'

export type RolesState = {
  memory: {
    roleTab: { readonly title: string; readonly markdown: string } | null
    failure: string
  }
  session: {
    tab: Tab
    roles: RoleState
    previous: string | null
    told: Record<string, string>
    entries: RoleEntry[]
  }
  project: {
    definitions: Definitions | null
  }
}

export const initialState: RolesState = {
  memory: {
    roleTab: null,
    failure: '',
  },
  session: {
    tab: 'settings',
    roles: { main: undefined, agents: {} },
    previous: null,
    told: {},
    entries: [],
  },
  project: {
    definitions: null,
  },
}
