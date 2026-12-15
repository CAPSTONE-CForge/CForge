import { describe, expect, it } from 'vitest'
import { adaptiveChanges, earlyLate } from '../src/adaptive/evidence'
import type { AttemptView, Decision } from '../src/adaptive/types'

// minute i of one day; only the fields the derivations read
const at = (i: number) => new Date(Date.UTC(2026, 11, 1, 9, i)).toISOString()
const sub = (i: number, o: string, passed: boolean, extra: Partial<AttemptView> = {}) =>
  ({ eventId: `e${i}`, ts: at(i), objective: o, activityId: `${o}-A${i}`, passed, duplicate: false, assistance: { hintMax: 0, visualizerBeforePass: false, revealed: false }, ...extra }) as AttemptView
const dec = (i: number, kind: Decision['kind'], o?: string) => ({ ts: at(i), kind, objective: o, reason: `${kind} ${i}` }) as Decision

describe('before vs after a change', () => {
  it('counts up to 3 submissions on the same objective on each side; the one that led to the change is before', () => {
    const attempts = [sub(1, '1.1', true), sub(2, '1.1', false), sub(3, '1.1', false), sub(4, '1.1', false), sub(5, '2.1', false), sub(6, '1.1', true), sub(7, '1.1', true), sub(8, '1.1', true), sub(9, '1.1', false)]
    const [c] = adaptiveChanges([dec(4, 'easier_activities', '1.1')], attempts)
    expect(c.before).toEqual({ n: 0, d: 3 }) // 2, 3, 4; minute 1 is outside the window and 2.1 is another objective
    expect(c.after).toEqual({ n: 3, d: 3 }) // 6, 7, 8
  })
  it('fewer than 2 on a side: no number for that side', () => {
    const [c] = adaptiveChanges([dec(1, 'explain_concept', '1.1')], [sub(1, '1.1', false), sub(2, '1.1', true), sub(3, '1.1', true)])
    expect(c.before).toBeNull()
    expect(c.after).toEqual({ n: 2, d: 2 })
  })
  it('groups decisions of one moment and objective, skips other kinds and identical resubmissions, newest first', () => {
    const attempts = [sub(1, '1.1', false), sub(2, '1.1', false, { duplicate: true }), sub(3, '1.1', false)]
    const out = adaptiveChanges([dec(1, 'easier_activities', '1.1'), dec(1, 'explain_concept', '1.1'), dec(1, 'continue_practice', '1.1'), dec(1, 'diagnostic'), dec(3, 'status_change', '1.1')], attempts)
    expect(out.map((c) => c.kinds)).toEqual([['status_change'], ['easier_activities', 'explain_concept']])
    expect(out[0].before).toEqual({ n: 0, d: 2 }) // minutes 1 and 3; the duplicate is not counted
  })
})

describe('early vs late', () => {
  it('needs 20 graded submissions', () => {
    expect(earlyLate(Array.from({ length: 19 }, (_, i) => sub(i, '1.1', true)))).toBeNull()
  })
  it('first 10 and last 10: passed, first tries passed, hints used', () => {
    // early: 10 different activities, 3 passed, all first tries, 6 with a hint; late: 10 retries of earlier activities, 9 passed, no hint
    const early = Array.from({ length: 10 }, (_, i) => sub(i, '1.1', i < 3, { activityId: `A${i}`, assistance: { hintMax: i < 6 ? 1 : 0, visualizerBeforePass: false, revealed: false } }))
    const late = Array.from({ length: 10 }, (_, i) => sub(20 + i, '1.1', i > 0, { activityId: `A${i}` }))
    const r = earlyLate([...early, ...late])!
    expect(r.early).toEqual({ passed: { n: 3, d: 10 }, firstTry: { n: 3, d: 10 }, hints: { n: 6, d: 10 } })
    expect(r.late).toEqual({ passed: { n: 9, d: 10 }, firstTry: { n: 0, d: 0 }, hints: { n: 0, d: 10 } })
  })
})
