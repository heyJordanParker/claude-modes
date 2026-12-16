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
      const { main } = mod.state.session.roles
      if (main === undefined) return undefined
      const color = roleOf(mod.state, undefined)?.color
      return (
        <Button key="role" plain label={`role: ${main}`} onPress={cycle}>
          <Text dimColor>role</Text> {color === undefined ? <Badge>{main}</Badge> : <Badge color={color}>{main}</Badge>}
        </Button>
      )
    },
  }
}
