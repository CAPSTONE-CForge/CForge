// Evidence records (item 11): identical resubmissions, response time, abandonment, reset record, misconception records.
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/content/bank'
import { buildModel, evidence, recommend } from '../src/adaptive'
import { THRESHOLDS, type ProgressEventDTO } from '../src/services/api/types'
import { submissionHash } from '../src/services/submissions'
import { applyObjective, correctSubmission, item, newStudent, secondTry, submit, wrongItemResponse } from './helpers'

const C_CODE = (code: string) => ACT['2.2-E1'].starter.replace('// Write the function call and store the previous score in a variable named old\n', `// Write the function call and store the previous score in a variable named old\n    ${code}\n`)
const MISTAKE = { kind: 'code' as const, code: C_CODE('int old = update(score);') }
const lastAttempt = async (st: Awaited<ReturnType<typeof newStudent>>) => (await st.model()).attempts.at(-1)!

describe('identical resubmissions are counted once', () => {
  it('line endings and trailing spaces do not make a new submission; any other change does', () => {
    const a = submissionHash({ kind: 'code', code: 'int x;\nreturn x;\n' })
    expect(submissionHash({ kind: 'code', code: 'int x;   \r\nreturn x;\r\n\r\n' })).toBe(a)
    expect(submissionHash({ kind: 'code', code: 'int x;\nreturn x; // again\n' })).not.toBe(a)
    expect(submissionHash({ kind: 'memory', cells: { b: '2', a: '1' } })).toBe(submissionHash({ kind: 'memory', cells: { a: '1', b: '2' } }))
  })
  it('the server marks the repeat; the engine lists it but takes no new evidence from it', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']) await applyObjective(st, so)
    await submit(st, '2.2-E1', MISTAKE)
    const first = await lastAttempt(st)
    await submit(st, '2.2-E1', MISTAKE) // identical
    const m = await st.model()
    expect(m.attempts.at(-1)).toMatchObject({ duplicate: true, duplicateOf: first.eventId })
    expect(m.objectives['2.2'].failures).toBe(1)
    expect(m.remediation).toBeNull() // an identical repeat is not a recurrence
    await submit(st, '2.2-E1', secondTry(MISTAKE)) // the same mistake in a new submission
    expect((await st.model()).remediation?.stage).toBe('confirm')
    expect(evidence(await st.model()).duplicates).toBe(1)
  })
})

describe('response time and abandonment', () => {
  it('the visible time before a submission is stored with the attempt', async () => {
    const st = await newStudent()
    await st.s.evaluation.evaluate({ activityId: '1.1-E2', submission: correctSubmission('1.1-E2'), context: 'practice', activeMs: 42_400 })
    expect((await lastAttempt(st)).responseMs).toBe(42_400)
    expect(evidence(await st.model()).medianResponseSec).toBe(42)
  })
  it('attempted, not completed, then left is abandoned; coming back or completing it is not', async () => {
    const st = await newStudent()
    const open = () => st.s.progress.append([{ type: 'activity_opened', payload: { activityId: '1.1-E2' } }])
    const leave = () => st.s.progress.append([{ type: 'activity_left', payload: { activityId: '1.1-E2', activeMs: 5000 } }])
    await open()
    await leave()
    expect((await st.model()).abandoned.size).toBe(0) // only looked at it
    await open()
    await submit(st, '1.1-E2', { kind: 'code', code: ACT['1.1-E2'].starter })
    await leave()
    let m = await st.model()
    expect([...m.abandoned]).toEqual(['1.1-E2'])
    expect(evidence(m).abandonmentRate).toBe(100)
    expect(m.activeMs['1.1-E2']).toBe(10_000)
    await open()
    expect((await st.model()).abandoned.size).toBe(0) // back at it
    await submit(st, '1.1-E2')
    await leave()
    m = await st.model()
    expect(m.abandoned.size).toBe(0)
    expect(m.firstSeen.has('1.1-E2')).toBe(true)
  })
})

describe('reset record', () => {
  it('Reset progress keeps a record; earlier records stay; the new-student state is restored', async () => {
    const st = await newStudent()
    await submit(st, '1.1-M1')
    await st.s.progress.reset()
    await submit(st, '1.1-M2')
    await st.s.progress.reset()
    const events = await st.s.progress.events()
    expect(events.map((e) => e.type)).toEqual(['progress_reset', 'progress_reset'])
    expect(events[1].type === 'progress_reset' && events[1].payload.archivedEvents).toBe(1)
    const m = await st.model()
    expect(m.resets).toHaveLength(2)
    expect(m.attempts).toHaveLength(0)
    expect(m.objectives['1.1'].status).toBe('not_assessed')
  })
  it('given a full log, the engine folds only what came after the last reset', async () => {
    const st = await newStudent()
    await submit(st, '1.1-M1')
    await submit(st, '1.1-M2')
    const before = await st.s.progress.events()
    const reset: ProgressEventDTO = { id: 'r1', studentId: 's', ts: new Date(Date.now() + 1000).toISOString(), schemaVersion: 1, type: 'progress_reset', payload: { archivedEvents: 2 } }
    const m = buildModel([...before, reset], st.content, THRESHOLDS)
    expect(m.objectives['1.1'].status).toBe('not_assessed')
    expect(m.resets).toEqual([reset.ts])
  })
})

describe('misconception records (proposed transitions, pending team confirmation)', () => {
  it('suspected → probable → supported → resolved, and records never change a status', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']) await applyObjective(st, so)
    await submit(st, '2.2-E1', MISTAKE)
    const rec = async () => (await st.model()).misconceptions.find((r) => r.objective === '2.2')!
    expect(await rec()).toMatchObject({ signature: 'M_ADDR_MISSING', state: 'suspected', occurrences: 1 })
    await submit(st, '2.2-E1', MISTAKE) // identical: counted once
    expect((await rec()).state).toBe('suspected')
    await submit(st, '2.2-E1', secondTry(MISTAKE))
    expect(await rec()).toMatchObject({ state: 'probable', occurrences: 2 })
    const rem = (await st.model()).remediation!
    await st.s.evaluation.evaluateItem({ itemId: rem.quickCheck.items[0], response: wrongItemResponse(item(rem.quickCheck.items[0])), remediationId: rem.id })
    expect((await rec()).state).toBe('supported')
    // reinforcement, then the saved challenge (already seen: it does not resolve the record)
    for (let i = 0; i < 2; i++) await submit(st, recommend(await st.model(), st.content).activityId!)
    expect((await rec()).reinforcedAt).toBeTruthy()
    await submit(st, '2.2-E1')
    expect((await rec()).state).toBe('supported')
    // an independent success on a 2.2 activity not seen before
    const m = await st.model()
    const unseen = st.content.byObjective['2.2'].find((a) => !m.firstSeen.has(a.id) && a.difficulty !== 'hard' && a.kind === 'code')!
    await submit(st, unseen.id)
    expect(await rec()).toMatchObject({ state: 'resolved' })
    expect((await rec()).evidence.map((e) => e.kind)).toEqual(['attempt', 'attempt', 'probe_failed', 'reinforced', 'unseen_success'])
  })
  it('a wrong skill-check answer only ever makes a record suspected', async () => {
    const st = await newStudent()
    const d = item('d3.1a')
    await st.s.evaluation.evaluateItem({ itemId: d.id, response: wrongItemResponse(d) })
    // the same item can be answered again only in a new run of the skill check (a retake)
    await st.s.progress.append([{ type: 'diagnostic_reset', payload: {} }])
    await st.s.evaluation.evaluateItem({ itemId: d.id, response: wrongItemResponse(d) })
    const recs = (await st.model()).misconceptions
    expect(recs.length).toBeGreaterThan(0)
    expect(recs.every((r) => r.state === 'suspected' && r.occurrences === 0 && r.signature.startsWith('subskill:'))).toBe(true)
  })
  it('the rules are configurable', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']) await applyObjective(st, so)
    await submit(st, '2.2-E1', MISTAKE)
    await submit(st, '2.2-E1', secondTry(MISTAKE))
    const m = buildModel(await st.s.progress.events(), st.content, THRESHOLDS, { occurrencesForProbable: 3, resolveNeedsReinforcement: true })
    expect(m.misconceptions.find((r) => r.objective === '2.2')!.state).toBe('suspected')
  })
})
