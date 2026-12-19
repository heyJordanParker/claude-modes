import { expect, test } from 'bun:test'
import { rolesOf } from '../src/roles.ts'

type Answer = (event: string, payload: object) => unknown

function sessions(answers: readonly Answer[]) {
  const asked: string[] = []
  const program = {
    ask: async (event: string, payload: object, options?: { readonly first?: boolean }) => {
      const answered: unknown[] = []
      for (const [index, answer] of answers.entries()) {
        asked.push(`${event} ${index}`)
        const value = answer(event, payload)
        if (value === undefined) continue
        answered.push(value)
        if (options?.first === true || (value as { readonly refuse?: string }).refuse !== undefined) break
      }
      return answered
    },
  }
  return { roles: rolesOf(program), asked }
}

const view = { roles: [], hooks: [], problems: [], folders: [], defaultRole: '' }
const session = (id: string) => (event: string, payload: object) => {
  if (event === 'Roles') return view
  if (event === 'Current' && (payload as { readonly session: string }).session === id) return { role: 'build', tab: null }
  return undefined
}

test('another app reads the roles of a project with three sessions by asking only the first of them', async () => {
  const { roles, asked } = sessions([session('a'), session('b'), session('c')])

  expect(await roles.roles('/project')).toEqual(view)
  expect(asked).toEqual(['Roles 0'])
})

test("another app reads a session's role by asking sessions only until that session answers", async () => {
  const { roles, asked } = sessions([session('a'), session('b'), session('c')])

  expect(await roles.current('b')).toEqual({ role: 'build', tab: null })
  expect(asked).toEqual(['Current 0', 'Current 1'])
})
