import type { Mod } from '../../node_modules/@cmodjs/core/mod.js'
import { Box, Button, Text } from '../../node_modules/@cmodjs/core/ui/elements.js'
import { factsOf } from '../jobs/role-gates.js'
import type { RoleSpec } from '../protocol.js'
import type { RolesState } from '../state.js'

export function SettingsTab({ mod, enter, defaultRole }: { readonly mod: Mod<RolesState>; readonly enter: (role: string) => void; readonly defaultRole: string }): JSX.Element {
  const { definitions } = mod.state.project
  const { failure } = mod.state.memory
  const { roles } = mod.state.session
  if (definitions === null) return <Text dimColor>{failure === '' ? 'Loading the roles…' : failure}</Text>

  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column">
        <Text bold>Roles</Text>
        {definitions.roles.length === 0 ? <Text dimColor>No roles yet. Add a Markdown file to one of the folders below, such as review.md.</Text> : null}
        {definitions.roles.map((role) => (
          <RoleLine role={role} isCurrent={role.name === roles.main} enter={enter} />
        ))}
      </Box>
      <Box flexDirection="column">
        <Text>{`New sessions start in ${defaultRole === '' ? 'the first role' : defaultRole}.`}</Text>
        <Text dimColor wrap="wrap">Change it under roles in /config, or for a project in .claude/cmods/roles/options.json.</Text>
      </Box>
      <Box flexDirection="column">
        <Text bold>Hook scripts</Text>
        {definitions.hooks.length === 0 ? <Text dimColor>None. Add a .ts file to hooks/ in one of the folders below.</Text> : null}
        {definitions.hooks.map((hook) => (
          <Text wrap="truncate-end">{`${hook.name}  on ${hook.events.join(', ')}${hook.roles.length === 0 ? '' : `  in ${hook.roles.join(', ')}`}`}</Text>
        ))}
      </Box>
      {definitions.problems.length === 0 ? (
        <Text dimColor>No problems.</Text>
      ) : (
        <Box flexDirection="column">
          <Text bold color="red">Problems</Text>
          {definitions.problems.map((problem) => (
            <Text color="red">{`${problem.source}: ${problem.message}`}</Text>
          ))}
        </Box>
      )}
      <Box flexDirection="column">
        <Text bold>Folders</Text>
        {definitions.folders.map((folder) => (
          <Text dimColor wrap="truncate-start">{folder}</Text>
        ))}
        <Text dimColor>A saved change applies to the next prompt.</Text>
      </Box>
    </Box>
  )
}

function RoleLine({ role, isCurrent, enter }: { readonly role: RoleSpec; readonly isCurrent: boolean; readonly enter: (role: string) => void }): JSX.Element {
  const facts = factsOf(role)
  return (
    <Box flexDirection="column">
      <Box gap={1}>
        <Button key={`enter:${role.name}`} variant={isCurrent ? 'primary' : 'secondary'} label={role.name} onPress={() => enter(role.name)}>
          <Text {...(role.color === undefined ? {} : { color: role.color })}>{role.name}</Text>
        </Button>
        <Text dimColor wrap="truncate-end">{role.description}</Text>
      </Box>
      {facts.map((fact) => (
        <Text dimColor>{`    ${fact}`}</Text>
      ))}
    </Box>
  )
}
