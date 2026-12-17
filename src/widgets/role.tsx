import { AbovePrompt, BelowPrompt, type WidgetInit } from '../../node_modules/@cmodjs/core/mod.js'
import { Badge } from '../../node_modules/@cmodjs/core/ui/components.js'
import { Button, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { roleOf } from '../role-state.js'
import type { RolesState } from '../state.js'

export function roleWidget(cycle: () => void): WidgetInit<RolesState> {
  return {
    id: 'role',
    title: 'Role',
    areas: [BelowPrompt, AbovePrompt],
    render: (mod) => {
      const role = roleOf(mod.state, undefined)
      if (role === undefined) return undefined
      const { name, color } = role
      return (
        <Button key="role" plain label={`role: ${name}`} onPress={cycle}>
          <Text dimColor>role</Text> {color === undefined ? <Badge>{name}</Badge> : <Badge color={color}>{name}</Badge>}
        </Button>
      )
    },
  }
}
