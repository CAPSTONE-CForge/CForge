// Formal Assessment Mode on the test server (same rules as the backend): learning requests are refused during a
// session, formal records stay apart from the progress events (no influence on the adaptive engine), and Reset Learning
// Progress does not touch them. Uses the TECHNICAL FIXTURE form, which is not a research instrument.
import { describe, expect, it } from 'vitest'
import { createMemoryServices } from './support/memoryServices'
import { THRESHOLDS } from '../src/services/api/types'
import { buildModel, indexContent } from '../src/adaptive'
import { isServiceError } from '../src/services/errors'

async function signedIn() {
  const s = createMemoryServices()
  const r = await s.auth.register({ displayName: 'Formal Tester', email: `formal-${Math.random().toString(36).slice(2)}@example.test`, password: 'password123' })
  return { s, id: r.session.student.id }
}
const code = async (p: Promise<unknown>) => { try { await p; return 'ok' } catch (e) { return isServiceError(e) ? e.code : String(e) } }

describe('formal assessment mode', () => {
  it('is off for a student without an authorized session, and nothing is refused', async () => {
    const { s } = await signedIn()
    expect(await s.formal.session()).toEqual({ provisioned: true, session: null })
    expect(await code(s.formal.start())).toBe('NO_FORMAL_SESSION')
    expect(await code(s.progress.append([{ type: 'diagnostic_reset', payload: {} }]))).toBe('ok')
  })

  it('refuses learning, tutor and AI requests only while the session is in progress', async () => {
    const { s, id } = await signedIn()
    s.formal.authorize(id)
    // authorized but not started: the learning environment still works
    expect(await code(s.progress.append([{ type: 'diagnostic_reset', payload: {} }]))).toBe('ok')
    await s.formal.start()
    expect((await s.formal.session()).session?.status).toBe('in_progress')
    const refused = await Promise.all([
      code(s.evaluation.evaluate({ activityId: '1.1-E1', submission: { kind: 'trace', lines: [] }, context: 'practice' })),
      code(s.evaluation.evaluateItem({ itemId: 'x', response: { kind: 'skip' } })),
      code(s.tutor.hint({ activityId: '1.1-E1', level: 1 })),
      code(s.tutor.ask({ activityId: '1.1-E1', question: 'why?' } as never)),
      code(s.progress.append([{ type: 'diagnostic_reset', payload: {} }])),
      code(s.progress.saveDraft('1.2-E1', 'int x;')),
      code(s.progress.reset()),
    ])
    expect(refused.every((c) => c === 'FORMAL_ASSESSMENT_ACTIVE')).toBe(true)
    await s.formal.finish()
    expect(await code(s.progress.append([{ type: 'diagnostic_reset', payload: {} }]))).toBe('ok')
  })

  it('keeps formal records apart: the learner model does not change, and a reset leaves them in place', async () => {
    const { s, id } = await signedIn()
    const content = indexContent(await s.content.catalog())
    const before = buildModel(await s.progress.events(), content, THRESHOLDS)
    s.formal.authorize(id)
    await s.formal.start()
    const { tasks, form } = await s.formal.tasks()
    expect(form.status).toBe('fixture')
    const construction = tasks.find((t) => t.taskType === 'construction')!
    const r = await s.formal.submit({ taskId: construction.id, submission: { kind: 'code', code: 'int larger(int a, int b) { return a > b ? a : b; }' }, clientRequestId: 'c1' })
    expect(r).toMatchObject({ submissionNo: 1, recorded: true, compiled: true })
    // FR-FAM-10: no score, diagnosis or test details reach the student
    expect(Object.keys(r).sort()).toEqual(['compiled', 'diagnostics', 'recorded', 'submissionNo', 'taskId'])
    // a repeated request is recorded once
    expect(await s.formal.submit({ taskId: construction.id, submission: { kind: 'code', code: 'x' }, clientRequestId: 'c1' })).toMatchObject({ submissionNo: 1, replay: true })
    await s.formal.finish()
    expect(await s.progress.events()).toEqual([])
    expect(buildModel(await s.progress.events(), content, THRESHOLDS)).toEqual(before)
    await s.progress.reset()
    const records = s.db.formalRecords()
    expect(records).toHaveLength(1)
    expect(records[0]).toMatchObject({ studentId: id, taskId: construction.id, scoreSatisfied: 3, scoreApplicable: 3 })
  })

  it('serves no hints or reference solutions, and refuses a session outside its window', async () => {
    const { s, id } = await signedIn()
    s.formal.authorize(id, { validFrom: new Date(Date.now() + 3_600_000).toISOString(), expiresAt: new Date(Date.now() + 7_200_000).toISOString() })
    expect((await s.formal.session()).session?.status).toBe('not_yet_open')
    expect(await code(s.formal.start())).toBe('FORMAL_SESSION_NOT_YET_OPEN')
    s.formal.authorize(id, { phase: 'post' })
    await s.formal.start()
    const { tasks } = await s.formal.tasks()
    expect(tasks.every((t) => !('hints' in t))).toBe(true)
    expect(JSON.stringify(tasks)).not.toContain('return a > b ? a : b')
  })
})
