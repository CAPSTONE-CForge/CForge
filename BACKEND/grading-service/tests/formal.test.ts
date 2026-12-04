// Formal Assessment Mode in the grading service (FR-FAM-04, -05, -09, -13): forms stay on the server, unvalidated forms are
// refused, the student sees only compiler and runtime messages, and every submission is scored on its criteria.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ACT, ACTIVITIES } from '../src/content/bank'
import { allForms, equivalenceProblems, validateForm } from '../src/content/formal/forms'
import type { FormalForm } from '../src/content/formal/types'

async function service(allowFixtures: boolean) {
  vi.resetModules()
  vi.stubEnv('CFORGE_ALLOW_FIXTURE_FORMS', allowFixtures ? 'true' : '')
  return import('../src/dispatch')
}
afterEach(() => vi.unstubAllEnvs())

describe('formal forms', () => {
  it('refuses a technical fixture outside a test environment', async () => {
    const { dispatch } = await service(false)
    expect(() => dispatch('/formal/tasks', { formId: 'FIXTURE-A' })).toThrow(/fixture/)
    const listed = dispatch('/formal/forms', {}) as { id: string; usable: boolean; status: string }[]
    expect(listed.every((f) => f.status !== 'fixture' || !f.usable)).toBe(true)
  })

  it('serves the tasks without reference solutions, hidden test code or hints', async () => {
    const { dispatch } = await service(true)
    const { tasks } = dispatch('/formal/tasks', { formId: 'FIXTURE-A' })
    expect(tasks).toHaveLength(4)
    const text = JSON.stringify(tasks)
    const form = allForms().find((f) => f.id === 'FIXTURE-A')!
    for (const t of form.tasks) {
      if (t.activity.kind !== 'trace') expect(text).not.toContain(t.activity.ref.trim().split('\n').find((l) => l.includes('return') || l.includes('*p ='))!.trim())
      for (const h of t.activity.tests.filter((x) => x.hidden && x.main)) expect(text).not.toContain(h.main!)
    }
    expect(tasks.every((t: Record<string, unknown>) => !('hints' in t))).toBe(true)
  })

  it('gives the student compiler and runtime messages only, and scores the submission on its criteria', async () => {
    const { dispatch } = await service(true)
    const wrong = dispatch('/formal/evaluate', { formId: 'FIXTURE-A', taskId: 'FX-A-4', submission: { kind: 'code', code: 'int larger(int a, int b) { return a; }' } })
    expect(Object.keys(wrong.student).sort()).toEqual(['compiled', 'diagnostics'])
    expect(wrong.student.compiled).toBe(true)
    expect(wrong.score.applicable).toBe(3)
    expect(wrong.score.satisfied).toBeLessThan(3)
    expect(wrong.evaluation.passed).toBe(false)
    const right = dispatch('/formal/evaluate', { formId: 'FIXTURE-A', taskId: 'FX-A-4', submission: { kind: 'code', code: 'int larger(int a, int b) { return a > b ? a : b; }' } })
    expect(right.score).toEqual({ satisfied: 3, applicable: 3 })
    expect(right.provenance.reportedBy).toBe('server')
  })

  it('refuses a task that is not on the assigned form', async () => {
    const { dispatch } = await service(true)
    expect(() => dispatch('/formal/evaluate', { formId: 'FIXTURE-A', taskId: 'FX-B-1', submission: { kind: 'trace', lines: [] } })).toThrow(/not on the assigned form/)
  })
})

describe('form validation', () => {
  it('accepts the fixtures and finds them structurally comparable', () => {
    const [a, b] = allForms()
    expect(validateForm(a, ACTIVITIES)).toEqual([])
    expect(equivalenceProblems(a, b)).toEqual([])
  })
  it('rejects a form that reuses an activity-bank item (FR-FAM-13) or claims validation without approval', () => {
    const bank = ACT['1.2-E1']
    const bad: FormalForm = { id: 'BAD', title: 'bad', version: '1', status: 'validated', tasks: [{ id: 'BAD-1', objective: '1.2', taskType: 'construction', integrated: false, transfer: null, activity: { ...bank, id: 'BAD-1' } }] }
    const problems = validateForm(bad, ACTIVITIES)
    expect(problems.some((p) => p.includes('same as activity-bank item 1.2-E1'))).toBe(true)
    expect(problems.some((p) => p.includes('without an approval record'))).toBe(true)
  })
})
