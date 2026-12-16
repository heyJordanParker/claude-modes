import type { Mod, ViewInit } from '../../node_modules/@cmodjs/core/mod.js'
import { Tabs } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Markdown } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { SettingsTab } from '../components/settings-tab.js'
import type { RolesState, Tab } from '../state.js'

export function rolesView(enter: (role: string) => void, defaultRole: () => string): ViewInit<RolesState> {
  return {
    id: 'roles',
    title: 'Roles',
    render: (mod) => {
      const tab = shownTab(mod)
      const { roleTab } = mod.state.memory
      const tabs = [...(roleTab === null ? [] : [{ key: 'role', label: roleTab.title }]), { key: 'settings', label: 'Settings' }]
      return (
        <Tabs tabs={tabs} selected={tab} onSelect={(key) => void (mod.state.session.tab = key as Tab)}>
          {tab === 'role' && roleTab !== null ? <Markdown text={roleTab.markdown.slice(0, 10000)} /> : <SettingsTab mod={mod} enter={enter} defaultRole={defaultRole()} />}
        </Tabs>
      )
    },
  }
}

function shownTab(mod: Mod<RolesState>): Tab {
  return mod.state.memory.roleTab === null ? 'settings' : mod.state.session.tab
}
