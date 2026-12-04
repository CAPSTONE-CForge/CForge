// The CAR condition of Independent Competency Verification (proposal Table 17: CAR at least 70%; THRESHOLDS.verificationCar).
// CAR = applicable rubric criteria satisfied ÷ applicable rubric criteria × 100, pooled over the qualifying submissions, on
// the criteria recorded when each submission was evaluated. Missing evidence is neither 0% nor 100%: it never passes the
// gate, never fails it, and the student can supply it.
//
// Each case runs the real flow (SO 1.1 to Applying Independently, then the two reserved Hard activities H1 and H3 passed
// independently) and sets the rubric counts recorded on the two verification submissions to the case's values.
import { describe, expect, it } from 'vitest'
import { buildModel } from '../src/adaptive'
import { THRESHOLDS } from '../src/services/api/types'
import type { ProgressEventDTO } from '../src/services/api/types'
import { applyObjective, newStudent, submit } from './helpers'

type Counts = [passed: number, total: number]
async function verify(h1: Counts, h3: Counts, extra?: (events: ProgressEventDTO[]) => ProgressEventDTO[]) {
  const st = await newStudent()
  await applyObjective(st, '1.1')
  await submit(st, '1.1-H1')
  await submit(st, '1.1-H3')
  let events = (await st.s.progress.events()).map((e) => {
    if (e.type !== 'attempt') return e
    const p = e.payload as { activityId: string; checksPassed: number; checksTotal: number }
    const set = p.activityId === '1.1-H1' ? h1 : p.activityId === '1.1-H3' ? h3 : null
    return set ? ({ ...e, payload: { ...p, checksPassed: set[0], checksTotal: set[1] } } as ProgressEventDTO) : e
  })
  if (extra) events = extra(events)
  const m = buildModel(events, st.content, THRESHOLDS)
  const o = m.objectives['1.1']
  const reasons = m.decisions.filter((d) => d.kind === 'verification').map((d) => d.reason)
  return { status: o.status, v: o.verification, reasons, last: reasons[reasons.length - 1] }
}

describe('CAR condition of verification (70%)', () => {
  it('the threshold is the one in the thresholds (not changed)', () => {
    expect(THRESHOLDS.verificationCar).toBe(70)
  })

  it('above 70% (9 of 10 criteria = 90%): Demonstrated Competency', async () => {
    const r = await verify([4, 5], [5, 5])
    expect(r.status).toBe('demonstrated')
    expect(r.v.passedAt).toBeTruthy()
  })

  it('exactly 70% (7 of 10): Demonstrated Competency (at the threshold counts)', async () => {
    const r = await verify([3, 5], [4, 5])
    expect(r.status).toBe('demonstrated')
  })

  it('below 70% (6 of 10 = 60%): not passed, the reason names the code accuracy, practice continues', async () => {
    const r = await verify([3, 5], [3, 5])
    expect(r.status).not.toBe('demonstrated')
    expect(r.v.passedAt).toBeUndefined()
    expect(r.v.notPassedAt).toBeTruthy()
    expect(r.v.offeredAt).toBeUndefined() // offered again after renewed independent evidence (FR-IV-06): no permanent block
    expect(r.last).toMatch(/code accuracy on them was 60%, below the 70% needed/)
  })

  it('completed but low accuracy (passes with supplementary criteria unmet: 1 of 6 and 6 of 6 = 58%): not passed', async () => {
    const r = await verify([1, 6], [6, 6])
    expect(r.status).not.toBe('demonstrated')
    expect(r.last).toMatch(/58%/)
  })

  it('mixed rubric sizes: criteria are pooled (2 of 2 and 5 of 10 = 7 of 12 = 58%), not the mean of the two rates (75%)', async () => {
    const r = await verify([2, 2], [5, 10])
    expect(r.status).not.toBe('demonstrated')
    expect(r.last).toMatch(/58%/)
  })

  it('no CAR evidence at all (no criteria recorded on either submission): not satisfied, not failed; the student is told how to supply it', async () => {
    const r = await verify([0, 0], [0, 0])
    expect(r.status).not.toBe('demonstrated') // never treated as 100%
    expect(r.v.passedAt).toBeUndefined()
    expect(r.v.notPassedAt).toBeUndefined() // never treated as 0%
    expect(r.v.offeredAt).toBeTruthy() // the offer stays open
    expect(r.v.carPendingAt).toBeTruthy()
    expect(r.last).toMatch(/not decided yet: 1\.1-H1, 1\.1-H3 were completed, but no code-accuracy \(rubric\) result was recorded/)
  })

  it('partially missing evidence (one submission without criteria, the other 5 of 5): still not decided', async () => {
    const r = await verify([0, 0], [5, 5])
    expect(r.status).not.toBe('demonstrated')
    expect(r.v.notPassedAt).toBeUndefined()
    expect(r.v.carPendingAt).toBeTruthy()
    expect(r.last).toMatch(/1\.1-H1 was completed, but no code-accuracy/)
  })

  it('incomplete evidence is supplied by a new independent submission of the same activity: then the gate decides', async () => {
    const again = (events: ProgressEventDTO[]) => {
      const h1 = events.filter((e) => e.type === 'attempt' && (e.payload as { activityId: string }).activityId === '1.1-H1').pop()!
      const last = events[events.length - 1]
      const ts = new Date(Date.parse(last.ts) + 60_000).toISOString()
      const p = h1.payload as { submissionNo: number }
      return [...events, { ...h1, id: `${h1.id}-again`, ts, payload: { ...p, evaluationId: 'again', submissionNo: p.submissionNo + 1, checksPassed: 4, checksTotal: 5 } } as ProgressEventDTO]
    }
    const r = await verify([0, 0], [5, 5], again)
    expect(r.reasons.some((x) => /not decided yet/.test(x))).toBe(true)
    expect(r.status).toBe('demonstrated') // 4 of 5 and 5 of 5 = 90%
    expect(r.v.carPendingAt).toBeUndefined()
  })

  it('evidence that can no longer be supplied (no submission left) does not qualify: the offer is not passed, not waived', async () => {
    // H1 passed on its third (last allowed) submission without criteria recorded
    const st = await newStudent()
    await applyObjective(st, '1.1')
    const wrong = { kind: 'code' as const, code: 'int main(void) { return 0; }\n' }
    await submit(st, '1.1-H1', wrong)
    await submit(st, '1.1-H1', { ...wrong, code: wrong.code + '// 2\n' })
    await submit(st, '1.1-H1')
    await submit(st, '1.1-H3')
    const events = (await st.s.progress.events()).map((e) => {
      const p = e.payload as { activityId?: string; passed?: boolean }
      return e.type === 'attempt' && p.activityId === '1.1-H1' && p.passed ? ({ ...e, payload: { ...p, checksPassed: 0, checksTotal: 0 } } as ProgressEventDTO) : e
    })
    const m = buildModel(events, st.content, THRESHOLDS)
    const v = m.objectives['1.1'].verification
    expect(m.objectives['1.1'].status).not.toBe('demonstrated')
    expect(v.passedAt).toBeUndefined()
    expect(v.notPassedAt).toBeTruthy()
    expect(v.carPendingAt).toBeUndefined()
  })
})
