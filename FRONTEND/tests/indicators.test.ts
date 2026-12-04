// Primary (Table 22) and supplementary indicators (proposal, Evaluation B), on designed histories with hand-counted results.
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/content/bank'
import { ITEM } from '../src/content/items'
import { practicePool, primaryIndicators, recommend, researchSkillCheck, RTA_NOT_AVAILABLE, supplementaryIndicators, transferAssignments, transferUnavailable } from '../src/adaptive'
import { answerDiagnostic, applyObjective, correctSubmission, item, newStudent, secondTry, submit, submitTwice, wrongItemResponse } from './helpers'

const starter = (id: string) => ({ kind: 'code' as const, code: ACT[id].starter })
const pri = async (st: Awaited<ReturnType<typeof newStudent>>) => primaryIndicators(await st.model(), st.content)
/** A student whose quick check confirmed a weakness after the 2.2-E1 mistake: reinforcement has started. */
async function reinforcing() {
  const st = await newStudent()
  for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']) await applyObjective(st, so)
  await submitTwice(st, '2.2-E1', { kind: 'code', code: ACT['2.2-E1'].starter.replace('// Write the function call and store the previous score in a variable named old\n', '// Write the function call and store the previous score in a variable named old\n    int old = update(score);\n') })
  const rem = (await st.model()).remediation!
  await st.s.evaluation.evaluateItem({ itemId: rem.quickCheck.items[0], response: wrongItemResponse(item(rem.quickCheck.items[0])), remediationId: rem.id })
  return st
}
/** The model as if the activity's attempts had been evaluated before it had rubric criteria (none recorded). */
const withoutRecordedCriteria = <M extends { attempts: { activityId: string; checksPassed: number; checksTotal: number }[] }>(m: M, id: string): M => ({
  ...m,
  attempts: m.attempts.map((a) => (a.activityId === id ? { ...a, checksPassed: 0, checksTotal: 0 } : a)),
})
const sup = async (st: Awaited<ReturnType<typeof newStudent>>) => supplementaryIndicators(await st.model(), st.content)

describe('primary indicators (Table 22)', () => {
  it('SCR: completed ÷ attempted per module, independent and guided apart', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2') // independent, completed
    await st.s.tutor.hint({ activityId: '1.1-M2', level: 1 })
    await submit(st, '1.1-M2') // guided, completed
    await submit(st, '1.1-H2', starter('1.1-H2')) // independent, not completed
    const f = (await pri(st)).scr.find((r) => r.module === 'functions')!
    expect(f.all).toEqual({ n: 2, d: 3, pct: 67 })
    expect(f.independent).toEqual({ n: 1, d: 2, pct: 50 })
    expect(f.guided).toEqual({ n: 1, d: 1, pct: 100 })
    expect((await pri(st)).scr.find((r) => r.module === 'pointers')!.all.pct).toBeNull() // nothing attempted
  })
  it('a hint on a failed try makes the whole activity guided, even if the pass comes later without one', async () => {
    const st = await newStudent()
    await st.s.tutor.hint({ activityId: '1.1-E2', level: 1 })
    await submit(st, '1.1-E2', starter('1.1-E2'))
    await submit(st, '1.1-E2')
    const f = (await pri(st)).scr.find((r) => r.module === 'functions')!
    expect(f.guided).toEqual({ n: 1, d: 1, pct: 100 })
    expect(f.independent.d).toBe(0)
  })
  it('CAR: rubric (concept) criteria met on the final submission; tests are not criteria; no criteria = not counted', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2', starter('1.1-E2'))
    await submit(st, '1.1-E2') // final: everything met
    await submit(st, '1.1-H2', starter('1.1-H2')) // final: the starter
    await submit(st, '1.1-M1')
    // every released activity now has criteria; an attempt evaluated before its activity had criteria recorded
    // none (historical evidence): it stands for the activity without criteria, and none are inferred for it
    const m = withoutRecordedCriteria(await st.model(), '1.1-M1')
    const r = m.attempts.find((a) => a.activityId === '1.1-H2')!
    const car = primaryIndicators(m, st.content).car.find((x) => x.objective === '1.1')!
    const e2 = ACT['1.1-E2'].checks.length, h2 = ACT['1.1-H2'].checks.length
    expect(m.attempts.filter((a) => a.activityId === '1.1-M1').every((a) => a.checksTotal === 0)).toBe(true)
    expect(car.independent).toEqual({ n: e2 + r.checksPassed, d: e2 + h2, pct: Math.round(((e2 + r.checksPassed) / (e2 + h2)) * 100) })
    expect(car.activities).toBe(3)
    expect(car.withoutCriteria).toBe(1)
  })
  it('CAR is not available for an objective whose attempted activities have no concept criteria', async () => {
    const st = await newStudent()
    await submit(st, '1.1-M1')
    expect(primaryIndicators(withoutRecordedCriteria(await st.model(), '1.1-M1'), st.content).car).toEqual([{ objective: '1.1', activities: 1, withoutCriteria: 1, independent: { n: 0, d: 0, pct: null }, all: { n: 0, d: 0, pct: null } }])
  })
  it('HLCR: Hard activities completed independently ÷ Hard activities attempted', async () => {
    const st = await newStudent()
    await applyObjective(st, '1.1')
    await submit(st, '1.1-H2')
    await submit(st, '1.1-H1', starter('1.1-H1'))
    expect((await pri(st)).hlcr).toEqual({ n: 1, d: 2, pct: 50 })
  })
  it('ARC: unsuccessful submissions on completed activities ÷ completed activities; identical repeats count once', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2', starter('1.1-E2'))
    await submit(st, '1.1-E2', starter('1.1-E2')) // identical: counted once
    await submit(st, '1.1-E2', secondTry(starter('1.1-E2')))
    await submit(st, '1.1-E2') // completed after 2 unsuccessful submissions
    await submit(st, '1.1-M2') // completed at once
    await submit(st, '1.1-H2', starter('1.1-H2')) // not completed: its failure does not count
    expect((await pri(st)).arc).toEqual({ unsuccessful: 2, completed: 2, value: 1 })
  })
  it('ARC counts only the submissions before the first success; help after completion does not make it guided', async () => {
    const st = await newStudent()
    await submit(st, '1.1-M2', starter('1.1-M2')) // 1 unsuccessful before the success
    await submit(st, '1.1-M2') // completed independently
    await st.s.tutor.hint({ activityId: '1.1-M2', level: 1 })
    await submit(st, '1.1-M2', secondTry(starter('1.1-M2'))) // after completion: not a retry
    const p = await pri(st)
    expect(p.arc).toEqual({ unsuccessful: 1, completed: 1, value: 1 })
    expect(p.scr.find((r) => r.module === 'functions')!.independent).toEqual({ n: 1, d: 1, pct: 100 })
    expect(p.car.find((x) => x.objective === '1.1')!.all.n).toBeLessThan(ACT['1.1-M2'].tests.length + ACT['1.1-M2'].checks.length) // CAR: the final submission
  })
  it('ARC is not available when nothing was completed (no division by zero)', async () => {
    const st = await newStudent()
    expect((await pri(st)).arc).toEqual({ unsuccessful: 0, completed: 0, value: null })
    await submit(st, '1.1-H2', starter('1.1-H2'))
    expect((await pri(st)).arc.value).toBeNull()
    expect((await pri(st)).hlcr).toEqual({ n: 0, d: 1, pct: 0 })
  })
  it('RTA (D6): the unseen check after reinforcement is the near-transfer activity; resuming the interrupted one is not', async () => {
    const st = await reinforcing()
    expect((await pri(st)).rta).toMatchObject({ n: 0, d: 0, pct: null, available: false, pending: 0 })
    await submit(st, recommend(await st.model(), st.content).activityId!) // the practice round (help allowed)
    expect((await pri(st)).rta).toMatchObject({ d: 0, available: false, pending: 1 }) // check due, not tried: not counted
    const check = recommend(await st.model(), st.content).activityId!
    await submit(st, check) // the near-transfer activity, unseen, solved without help
    await submit(st, '2.2-E1') // the interrupted activity, resumed: not a transfer task
    const m = await st.model()
    expect(m.transfers).toHaveLength(1)
    expect(m.transfers[0]).toMatchObject({ originActivityId: '2.2-E1', activityId: check, passed: true, independent: true, distance: 'near' })
    expect(check).not.toBe('2.2-E1')
    expect(st.content.activities[check].reserved).toBeFalsy()
    expect((await pri(st)).rta).toMatchObject({ n: 1, d: 1, pct: 100, available: true, notCounted: 0, pending: 0 })
  })
  it('RTA: a check on an activity seen before the assignment is reported, not counted', async () => {
    const st = await reinforcing()
    const rem = (await st.model()).remediation!
    const pool = practicePool(st.content, rem.subSkill, rem.originObjective, rem.originActivityId)
    await st.s.progress.append([...pool.own, ...pool.contextual].map((a) => ({ type: 'activity_opened' as const, payload: { activityId: a.id } })))
    await submit(st, recommend(await st.model(), st.content).activityId!) // practice round: the check becomes due
    await submit(st, recommend(await st.model(), st.content).activityId!) // every pool activity had been seen: engine fallback
    const m = await st.model()
    expect(m.transfers).toHaveLength(1)
    expect((await pri(st)).rta).toMatchObject({ n: 0, d: 0, pct: null, available: false, notCounted: 1 })
  })
  it('RTA: an exhausted pool is recorded with its reason, before and after the fallback check', async () => {
    const st = await reinforcing()
    const rem = (await st.model()).remediation!
    const pool = practicePool(st.content, rem.subSkill, rem.originObjective, rem.originActivityId)
    await st.s.progress.append([...pool.own, ...pool.contextual].map((a) => ({ type: 'activity_opened' as const, payload: { activityId: a.id } })))
    await submit(st, recommend(await st.model(), st.content).activityId!) // practice round: the check becomes due
    // due, not tried, and no unseen activity of the sub-skill is left: unavailable, with the reason
    expect(transferUnavailable(await st.model(), st.content)).toMatchObject({ subSkill: rem.subSkill, reason: expect.stringMatching(/^pool exhausted/) })
    expect((await pri(st)).rta).toMatchObject({ d: 0, available: false, reason: RTA_NOT_AVAILABLE, pending: 1, exhausted: 1 })
    await submit(st, recommend(await st.model(), st.content).activityId!) // the engine's fallback: a seen activity
    const [t] = transferAssignments(await st.model(), undefined, st.content)
    expect(t).toMatchObject({ eligible: false, unseenAtAssignment: 0, reason: expect.stringMatching(/^pool exhausted: every released practice activity of the sub-skill had been seen/) })
    expect((await pri(st)).rta).toMatchObject({ d: 0, available: false, notCounted: 1, exhausted: 1 })
  })
  it('RTA eligibility: the resumed activity, a verification task and an activity not exercising the sub-skill never count', async () => {
    const st = await reinforcing()
    await submit(st, recommend(await st.model(), st.content).activityId!)
    await submit(st, recommend(await st.model(), st.content).activityId!) // an eligible check
    const m = await st.model()
    const base = m.transfers[0]
    expect(transferAssignments(m, undefined, st.content)[0]).toMatchObject({ eligible: true, exercisesSubSkill: true, reason: null })
    const untagged = Object.values(st.content.activities).find((a) => !a.reserved && !a.challenge && ![...st.content.activitySkills[a.id]].some((x) => x === base.subSkill || st.content.subSkills[x]?.foundation === base.subSkill))!
    const reserved = Object.values(st.content.activities).find((a) => a.reserved)!
    const variants = [
      { ...base, activityId: base.originActivityId },
      { ...base, activityId: reserved.id },
      { ...base, activityId: untagged.id },
    ]
    const rows = transferAssignments({ ...m, transfers: variants }, undefined, st.content)
    expect(rows.map((r) => [r.eligible, r.reason])).toEqual([
      [false, 'the resumed (interrupted) activity, not a transfer activity'],
      [false, 'not a released practice activity (verification task or integrated challenge)'],
      [false, 'does not exercise the reinforced sub-skill'],
    ])
    expect(primaryIndicators({ ...m, transfers: variants }, st.content).rta).toMatchObject({ n: 0, d: 0, pct: null, available: false, reason: RTA_NOT_AVAILABLE, notCounted: 3 })
  })
})

describe('supplementary indicators (proposal definitions)', () => {
  it('independent completion, guided vs independent, hint dependency, error correction, consistency, abandonment', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2', starter('1.1-E2'))
    await submit(st, '1.1-E2') // own error, then completed independently
    await st.s.tutor.hint({ activityId: '1.1-M1', level: 1 })
    await st.s.tutor.hint({ activityId: '1.1-M1', level: 2 })
    await submit(st, '1.1-M1') // seeded-error (fix) task, completed with help: guided
    await submit(st, '1.1-M2') // completed independently
    await st.s.progress.append([{ type: 'activity_opened', payload: { activityId: '1.1-H2' } }])
    await submit(st, '1.1-H2', starter('1.1-H2')) // own error, not fixed, then left: abandoned
    await st.s.progress.append([{ type: 'activity_left', payload: { activityId: '1.1-H2', activeMs: 1000 } }])
    const x = await sup(st)
    // hand count: 4 attempted activities; independently completed E2, M2; guided success M1; abandoned H2
    expect(x.independentCompletion).toEqual({ n: 2, d: 4, pct: 50 })
    expect(x.guidedVsIndependent).toEqual([{ objective: '1.1', attempted: 4, independent: { n: 2, d: 4, pct: 50 }, guided: { n: 1, d: 4, pct: 25 } }])
    expect(x.hintDependency).toEqual({ activities: 4, hints: 2, meanHints: 0.5, meanHighestLevel: 0.5, hintsAfterCompletion: 0 }) // (0 + 2 + 0 + 0) ÷ 4
    expect(x.errorCorrection).toEqual({ all: { n: 1, d: 3, pct: 33 }, seeded: { n: 0, d: 1, pct: 0 }, own: { n: 1, d: 2, pct: 50 } })
    expect(x.consistency).toEqual([{ objective: '1.1', distinctIndependent: 2, attempted: 4 }])
    expect(x.abandonment).toEqual({ n: 1, d: 4, pct: 25 })
    expect(x.skillIntegration.all).toEqual({ n: 0, d: 0, pct: null }) // no challenge attempted: not available
    expect(x.knowledgeTransfer).toEqual({ near: { n: 0, d: 0, pct: null }, far: { n: 0, d: 0, pct: null } })
  })
  it('execution tracing accuracy: predictions correct ÷ prompts, summed over submissions', async () => {
    const st = await newStudent()
    const right = correctSubmission('1.1-E1')
    if (right.kind !== 'trace') throw new Error('1.1-E1 is a trace activity')
    const n = right.lines.length
    await submit(st, '1.1-E1', { kind: 'trace', lines: ['999', ...right.lines.slice(1)] }) // n − 1 of n
    await submit(st, '1.1-E1', right) // n of n
    const t = (await sup(st)).tracing
    expect(t).toEqual({ n: 2 * n - 1, d: 2 * n, pct: Math.round(((2 * n - 1) / (2 * n)) * 100), submissions: 2, missing: 0 })
  })
  it('conceptual understanding: a skipped skill-check item was presented and is not correct', async () => {
    const st = await newStudent()
    await answerDiagnostic(st, { '1.1': 'right', '1.2': 'skip' })
    const diag = Object.values(ITEM).filter((i) => i.purpose === 'diagnostic')
    const right = diag.filter((i) => i.so === '1.1').length
    const all = right + diag.filter((i) => i.so === '1.2').length
    const c = (await sup(st)).conceptual
    expect(c.diagnostic).toEqual({ n: right, d: all, pct: Math.round((right / all) * 100) })
    expect(c.quickCheck.pct).toBeNull()
  })
  it('the measurement window keeps only evidence recorded inside it', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2')
    const from = new Date(Date.now() + 5).toISOString()
    await new Promise((r) => setTimeout(r, 10))
    await submit(st, '1.1-M2', starter('1.1-M2'))
    const m = await st.model()
    expect(supplementaryIndicators(m, st.content).independentCompletion).toEqual({ n: 1, d: 2, pct: 50 })
    expect(supplementaryIndicators(m, st.content, { from }).independentCompletion).toEqual({ n: 0, d: 1, pct: 0 })
    expect(primaryIndicators(m, st.content, { to: from }).arc).toEqual({ unsuccessful: 0, completed: 1, value: 0 })
  })
})

describe('D15 and D31: skill-check run selection, assistance after completion', () => {
  it('research uses the first completed skill-check run; a better later run is kept but not selected', async () => {
    const st = await newStudent()
    expect(researchSkillCheck(await st.model(), st.content)).toMatchObject({ run: null, presented: 0 })
    expect((await sup(st)).conceptual.diagnostic.pct).toBeNull() // no completed run: not available, not 0
    await answerDiagnostic(st, { '1.1': 'right', '1.2': 'skip' })
    await st.s.progress.append([{ type: 'diagnostic_reset', payload: {} }])
    await answerDiagnostic(st, { '1.1': 'right', '1.2': 'right' })
    const m = await st.model()
    const diag = Object.values(ITEM).filter((i) => i.purpose === 'diagnostic')
    const n11 = diag.filter((i) => i.so === '1.1').length, n12 = diag.filter((i) => i.so === '1.2').length
    expect(m.diagnosticRuns.map((r) => [r.run, !!r.completedAt, r.responses.length])).toEqual([[1, true, n11 + n12], [2, true, n11 + n12]])
    const sc = researchSkillCheck(m, st.content)
    expect(sc).toMatchObject({ run: 1, runsRecorded: 2, runsCompleted: 2, presented: n11 + n12, correct: n11, incorrect: 0, skipped: n12, notPresented: diag.length - n11 - n12 })
    expect((await sup(st)).conceptual.diagnostic).toEqual({ n: n11, d: n11 + n12, pct: Math.round((n11 / (n11 + n12)) * 100) }) // not run 2's 100%
    expect(researchSkillCheck(m, st.content, { from: sc.completedAt! })).toMatchObject({ run: 2, correct: n11 + n12 }) // run 1 outside the window
  })
  it('zero performance is 0%; items never presented are not counted as incorrect', async () => {
    const st = await newStudent()
    for (const it of Object.values(ITEM).filter((i) => i.purpose === 'diagnostic' && i.so === '1.1')) await st.s.evaluation.evaluateItem({ itemId: it.id, response: wrongItemResponse(it) })
    await expect(st.s.evaluation.evaluateItem({ itemId: Object.values(ITEM).find((i) => i.purpose === 'diagnostic' && i.so === '1.2')!.id, response: { kind: 'skip' } })).rejects.toThrow(/not presented/)
    await st.s.progress.append([{ type: 'diagnostic_completed', payload: {} }])
    const n11 = Object.values(ITEM).filter((i) => i.purpose === 'diagnostic' && i.so === '1.1').length
    const sc = researchSkillCheck(await st.model(), st.content)
    expect(sc).toMatchObject({ run: 1, presented: n11, correct: 0, incorrect: n11, skipped: 0 })
    expect((await sup(st)).conceptual.diagnostic).toEqual({ n: 0, d: n11, pct: 0 })
  })
  it('a hint asked after completing an activity independently keeps the completion independent and is reported apart', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2')
    await st.s.tutor.hint({ activityId: '1.1-E2', level: 1 })
    const x = await sup(st)
    expect(x.independentCompletion).toEqual({ n: 1, d: 1, pct: 100 })
    expect(x.hintDependency).toEqual({ activities: 1, hints: 0, meanHints: 0, meanHighestLevel: 0, hintsAfterCompletion: 1 })
    expect((await st.model()).hintRequests).toHaveLength(1) // still recorded
  })
})
