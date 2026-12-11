// The task panel hides the shared rules behind "Rules" by their exact text (components/taskRules.ts).
import { expect, test } from 'vitest'
import { GENERAL_RULES, shortCall } from '../src/components/taskRules'
import { ACTIVITIES } from '../src/content/bank'
import { toActivityDTO } from '../src/content/catalog'
import { CHALLENGES } from '../src/content/challenges'

const ALL = [...ACTIVITIES, ...CHALLENGES].map(toActivityDTO)

test('every line repeated across objectives is a listed rule, and every listed rule is still in the content', () => {
  const objectives = new Map<string, Set<string>>()
  for (const a of ALL) for (const t of [...a.requirements, ...a.constraints]) objectives.set(t, (objectives.get(t) ?? new Set()).add(a.objective))
  // the one repeated line that is the student's decision, so it stays visible
  const visible = 'Choose the parameter types yourself; the sample call shows how the tests use your function.'
  const repeated = [...objectives].filter(([t, o]) => o.size > 2 && t !== visible).map(([t]) => t)
  expect(repeated.filter((t) => !GENERAL_RULES.has(t))).toEqual([])
  expect([...GENERAL_RULES].filter((t) => !objectives.has(t))).toEqual([])
})

test('no graded criterion and no required signature is hidden', () => {
  expect(ALL.flatMap((a) => a.checks).filter((c) => GENERAL_RULES.has(c.description))).toEqual([])
  expect([...GENERAL_RULES].filter((t) => /signature/.test(t))).toEqual([])
})

test('a sample call loses only its printf', () => {
  expect(shortCall('printf("%d\\n", area(6, 3));')).toBe('area(6, 3)')
  expect(shortCall('printf("%d %d\\n", f(1), g(2));')).toBe('f(1), g(2)')
  expect(shortCall('printf("%d\\n", strLen("abc"));')).toBe('strLen("abc")')
  expect(shortCall('printf("%d\\n", f(4) + 1);')).toBe('printf("%d\\n", f(4) + 1);')
  expect(shortCall('int x = 3;\nprintf("%d\\n", f(x));')).toBe('int x = 3;\nprintf("%d\\n", f(x));')
  expect(shortCall('greet(2);')).toBe('greet(2);')
})
