// Phase 6 progression learners A–F (Functions → Pointers → Parameter Passing), each built only from graded submissions
// through the in-memory server (real grader, real event log) and the real adaptive engine. Thresholds are the fixed
// provisional ones (THRESHOLDS); nothing is set directly. Runtime counterparts on the isolated stack: PHASE6_TEST_RESULTS.md.
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/content/bank'
import { RESERVED_VERIFICATION } from '../src/content/verificationPool'
import { activityAccess, buildModel, practicePool, primaryIndicators, recommend, statusOf, transferUnavailable } from '../src/adaptive'
import { THRESHOLDS } from '../src/services/api/types'
import { applyObjective, item, newStudent, secondTry, submit, submitTwice, wrongItemResponse, type Student } from './helpers'

const NOT_ADDRESS = ACT['2.2-E1'].starter.replace('// Write the function call and store the previous score in a variable named old\n', '// Write the function call and store the previous score in a variable named old\n    int old = update(score);\n')
const NOT_STORED = ACT['2.2-E1'].starter.replace('// Write the function call and store the previous score in a variable named old\n', '// Write the function call and store the previous score in a variable named old\n    update(&score);\n    int old = 0;\n')
const verify = async (st: Student, o: string) => { for (const id of RESERVED_VERIFICATION[o as keyof typeof RESERVED_VERIFICATION]) await submit(st, id) }
const toPointers = ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']

/** The cross-module cycle of Learner B: mistake twice → quick check confirms → practice round → unseen check → resume. */
async function cycle(st: Student, mistake: string) {
  await submitTwice(st, '2.2-E1', { kind: 'code', code: mistake })
  const rem = (await st.model()).remediation!
  await st.s.evaluation.evaluateItem({ itemId: rem.quickCheck.items[0], response: wrongItemResponse(item(rem.quickCheck.items[0])), remediationId: rem.id })
  await submit(st, recommend(await st.model(), st.content).activityId!) // practice round
  const check = recommend(await st.model(), st.content).activityId!
  await submit(st, check) // unseen near-transfer check, independent
  return { rem, check }
}

describe('Phase 6 learners A–F', () => {
  it('A (strong): Functions → Pointers → Parameter Passing in order; each objective applied, then verified on its two reserved Hard tasks', async () => {
    const st = await newStudent('Learner A')
    for (const o of [...toPointers, '2.2']) {
      await applyObjective(st, o)
      await verify(st, o)
      expect(statusOf(await st.model(), o as never)).toBe('demonstrated')
    }
    const m = await st.model()
    expect(m.remediation).toBeNull()
    expect(m.remediations).toHaveLength(0)
    expect(primaryIndicators(m, st.content).rta).toMatchObject({ d: 0, available: false }) // no reinforcement: RTA not available, never 0
  })

  it('B (one weak prerequisite): one cycle on 3.1.address-of, then the interrupted 2.2 activity is solved and 2.2 continues', async () => {
    const st = await newStudent('Learner B')
    for (const o of toPointers) await applyObjective(st, o)
    const { rem, check } = await cycle(st, NOT_ADDRESS)
    expect(rem).toMatchObject({ subSkill: '3.1.address-of', originActivityId: '2.2-E1' })
    expect(check).not.toBe('2.2-E1')
    expect(st.content.activities[check].reserved).toBeFalsy()
    await submit(st, '2.2-E1') // resumed, solved without help
    const m = await st.model()
    expect(m.remediation).toBeNull()
    expect(m.remediations.at(-1)).toMatchObject({ stage: 'done', subSkill: '3.1.address-of' })
    expect(primaryIndicators(m, st.content).rta).toMatchObject({ n: 1, d: 1, pct: 100 })
    expect(recommend(m, st.content).objective).toBe('2.2')
  })

  it('C (several weak prerequisites): after the 3.1 cycle the resumed activity fails on 1.4.store-return: the cycle is superseded by one for 1.4', async () => {
    const st = await newStudent('Learner C')
    for (const o of toPointers) await applyObjective(st, o)
    await cycle(st, NOT_ADDRESS)
    await submit(st, '2.2-E1', { kind: 'code', code: NOT_STORED }) // the resumed activity fails on another prerequisite
    const m = await st.model()
    expect(m.remediations.find((r) => r.subSkill === '3.1.address-of')).toMatchObject({ stage: 'superseded' })
    expect(m.remediation).toMatchObject({ subSkill: '1.4.store-return', originActivityId: '2.2-E1' })
    // the first cycle's unseen check still counts once for RTA; the second cycle has not reached its check
    expect(primaryIndicators(m, st.content).rta).toMatchObject({ n: 1, d: 1 })
  })

  it('D (practice passes, verification fails): three unsuccessful submissions on a reserved task do not verify; the objective stays Applying', async () => {
    const st = await newStudent('Learner D')
    await applyObjective(st, '1.1')
    const bad = { kind: 'code' as const, code: ACT['1.1-H1'].starter }
    await submit(st, '1.1-H1', bad)
    await submit(st, '1.1-H1', secondTry(bad))
    await submit(st, '1.1-H1', secondTry(secondTry(bad)))
    const m = await st.model()
    expect(m.objectives['1.1'].status).toBe('applying')
    expect(m.objectives['1.1'].verification.passedAt).toBeFalsy()
    // the attempt is used up (FR-IV-06): verification is deferred until renewed practice evidence, so H3 is closed now
    expect(activityAccess(m, st.content, '1.1-H3').allowed).toBe(false)
  })

  it('E (returning weakness): after the 3.1 cycle is completed, the same mistake later gets a hint first, then a quick check on its repeat', async () => {
    const st = await newStudent('Learner E')
    for (const o of toPointers) await applyObjective(st, o)
    await cycle(st, NOT_ADDRESS)
    await submit(st, '2.2-E1')
    expect((await st.model()).remediation).toBeNull()
    await submit(st, '2.2-E2') // two independent Easy successes: Medium is next
    // later, on a Medium 2.2 activity, the same &-omission comes back
    const later = '2.2-M3'
    const code = ACT[later].ref.replace('warmUp(&room, 3)', 'warmUp(room, 3)')
    expect(code).not.toBe(ACT[later].ref)
    await submit(st, later, { kind: 'code', code })
    let m = await st.model()
    expect(m.attempts.at(-1)!.diagnosis.subSkill).toBe('3.1.address-of')
    expect(m.remediation).toBeNull() // 3.1 is applied: a hint first (watch), not straight back into a cycle
    expect(m.decisions.at(-1)).toMatchObject({ kind: 'continue_practice', subSkill: '3.1.address-of' })
    await submit(st, later, { kind: 'code', code: `${code}\n// again` })
    m = await st.model()
    expect(m.remediation).toMatchObject({ subSkill: '3.1.address-of', originActivityId: later, stage: 'confirm' })
  })

  it('F (exhausted pool): every pool activity seen before the check: RTA Not available with the reason, never counted as 0', async () => {
    const st = await newStudent('Learner F')
    for (const o of toPointers) await applyObjective(st, o)
    await submitTwice(st, '2.2-E1', { kind: 'code', code: NOT_ADDRESS })
    const rem = (await st.model()).remediation!
    await st.s.evaluation.evaluateItem({ itemId: rem.quickCheck.items[0], response: wrongItemResponse(item(rem.quickCheck.items[0])), remediationId: rem.id })
    const pool = practicePool(st.content, rem.subSkill, rem.originObjective, rem.originActivityId)
    await st.s.progress.append([...pool.own, ...pool.contextual].map((a) => ({ type: 'activity_opened' as const, payload: { activityId: a.id } })))
    await submit(st, recommend(await st.model(), st.content).activityId!)
    expect(transferUnavailable(await st.model(), st.content)).toMatchObject({ reason: expect.stringMatching(/^pool exhausted/) })
    expect(primaryIndicators(await st.model(), st.content).rta).toMatchObject({ d: 0, pct: null, available: false, exhausted: 1 })
  })
})

describe('Phase 6 persistence of the learner model', () => {
  it('the model is rebuilt identically after a refresh, a logout/login, and from the stored event log alone (restart)', async () => {
    const st = await newStudent('Learner P')
    for (const o of toPointers) await applyObjective(st, o)
    await submitTwice(st, '2.2-E1', { kind: 'code', code: NOT_ADDRESS })
    const before = JSON.stringify(await st.model())
    expect(JSON.stringify(await st.model())).toBe(before) // refresh: rebuilt from the same events
    const me = (await st.s.auth.current())!
    await st.s.auth.logout()
    await expect(st.s.progress.events()).rejects.toBeTruthy()
    await st.s.auth.login({ email: me.email, password: 'password123' })
    expect(JSON.stringify(await st.model())).toBe(before)
    // a restart keeps nothing in memory but the stored events: fold them again from scratch
    const events = st.s.db.events(me.id)
    expect(JSON.stringify(buildModel(events, st.content, THRESHOLDS))).toBe(before)
  })
  it('progress reset: the model starts over; the earlier events stay in the log as history', async () => {
    const st = await newStudent('Learner R')
    await applyObjective(st, '1.1')
    await st.s.progress.reset()
    const m = await st.model()
    expect(m.objectives['1.1'].status).toBe('not_assessed')
    expect((await st.s.progress.events()).map((e) => e.type)).toEqual(['progress_reset'])
    // the history is kept in the stored log (backend: historical events; runtime evidence in PHASE6_TEST_RESULTS.md)
  })
})
