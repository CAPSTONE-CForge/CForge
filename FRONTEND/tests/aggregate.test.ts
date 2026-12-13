// FR-LA-03: Learning Analytics aggregated by module, objective, difficulty, learning mode and time, on synthetic students
// driven through the in-memory server (real grader, real engine). Hand-counted expectations.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/content/bank'
import { FIXTURE_FORMS } from '../src/content/formal/fixtures'
import {
  evidence, functionalCorrectness, inScope, isFiltered, modeOf, notApplicable, periodBounds, practicePool, primaryIndicators, recommend, scopedAnalytics, supplementaryIndicators,
  type LearnerModel,
} from '../src/adaptive'
import { answerDiagnostic, applyObjective, item, newStudent, secondTry, submit, submitTwice, wrongItemResponse } from './helpers'

const starter = (id: string) => ({ kind: 'code' as const, code: ACT[id].starter })
/** Noon on a day of December 2026, local time. */
const D = (day: number, h = 12) => new Date(2026, 11, day, h).toISOString()
/** The model with its submissions re-dated, in order (synthetic times for the time-period tests). */
const retime = (m: LearnerModel, ...ts: string[]): LearnerModel => {
  expect(m.attempts).toHaveLength(ts.length)
  return { ...m, attempts: m.attempts.map((a, i) => ({ ...a, ts: ts[i] })) }
}
/** A student whose quick check confirmed a weakness after the 2.2-E1 mistake: reinforcement has started. */
async function reinforcing() {
  const st = await newStudent()
  for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']) await applyObjective(st, so)
  await submitTwice(st, '2.2-E1', { kind: 'code', code: ACT['2.2-E1'].starter.replace('// Write the function call and store the previous score in a variable named old\n', '// Write the function call and store the previous score in a variable named old\n    int old = update(score);\n') })
  const rem = (await st.model()).remediation!
  await st.s.evaluation.evaluateItem({ itemId: rem.quickCheck.items[0], response: wrongItemResponse(item(rem.quickCheck.items[0])), remediationId: rem.id })
  return st
}
/** Reinforcement finished with one eligible near-transfer check solved independently, then the interrupted activity resumed. */
async function transferred() {
  const st = await reinforcing()
  await submit(st, recommend(await st.model(), st.content).activityId!) // practice round
  const check = recommend(await st.model(), st.content).activityId!
  await submit(st, check)
  await submit(st, '2.2-E1') // resumed
  return { st, check, m: await st.model() }
}
/** Ten Medium passes over Functions, two over Pointers (3.1), and one failed Hard Functions activity. */
async function twoModules() {
  const st = await newStudent()
  for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1']) await applyObjective(st, so)
  await submit(st, '1.1-H2', starter('1.1-H2'))
  return { st, m: await st.model() }
}

describe('FR-LA-03 aggregation', () => {
  it('with no filter the page shows exactly the existing indicators (formulas unchanged)', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2', starter('1.1-E2'))
    await submit(st, '1.1-E2')
    await st.s.tutor.hint({ activityId: '1.1-M2', level: 1 })
    await submit(st, '1.1-M2')
    await submit(st, '1.1-H2', starter('1.1-H2'))
    const m = await st.model()
    const v = scopedAnalytics(m, st.content, {})
    expect(isFiltered({})).toBe(false)
    expect(v.primary).toEqual(primaryIndicators(m, st.content))
    expect(v.supplementary).toEqual(supplementaryIndicators(m, st.content))
    expect(v.functional).toEqual(functionalCorrectness(m))
    expect(v.evidence).toEqual(evidence(m, st.content))
    expect(v.submissions).toEqual(m.attempts)
  })

  it('by module and by specific objective', async () => {
    const { st, m } = await twoModules()
    const pointers = st.content.objectives['3.1'].module
    const fn = scopedAnalytics(m, st.content, { module: 'functions' })
    expect(fn.activities).toBe(11)
    expect(fn.primary.scr.find((r) => r.module === 'functions')!.all).toEqual({ n: 10, d: 11, pct: 91 })
    expect(fn.primary.scr.find((r) => r.module === pointers)!.all.pct).toBeNull()
    expect(fn.primary.hlcr).toEqual({ n: 0, d: 1, pct: 0 })
    const ptr = scopedAnalytics(m, st.content, { module: pointers })
    expect(ptr.activities).toBe(2)
    expect(ptr.primary.scr.find((r) => r.module === pointers)!.all).toEqual({ n: 2, d: 2, pct: 100 })
    expect(ptr.primary.hlcr.pct).toBeNull() // no Hard activity: not available, never 0
    const so = scopedAnalytics(m, st.content, { objective: '1.1' })
    expect(so.activities).toBe(3)
    expect(so.primary.car.map((r) => r.objective)).toEqual(['1.1'])
    expect(so.supplementary.independentCompletion).toEqual({ n: 2, d: 3, pct: 67 })
  })

  it('by difficulty, and combined filters', async () => {
    const { st, m } = await twoModules()
    const hard = scopedAnalytics(m, st.content, { difficulty: 'hard' })
    expect(hard.activities).toBe(1)
    expect(hard.primary.hlcr).toEqual({ n: 0, d: 1, pct: 0 })
    expect(hard.primary.arc.value).toBeNull() // nothing completed
    const medium = scopedAnalytics(m, st.content, { difficulty: 'medium' })
    expect(medium.activities).toBe(12)
    expect(medium.primary.hlcr.pct).toBeNull()
    expect(notApplicable({ difficulty: 'medium' }).hlcr).toBe('HLCR counts Hard activities only.')
    expect(notApplicable({ difficulty: 'hard' }).hlcr).toBeNull()
    expect(scopedAnalytics(m, st.content, { module: 'functions', difficulty: 'medium', objective: '1.2' }).activities).toBe(2)
    expect(scopedAnalytics(m, st.content, { module: 'functions', objective: '3.1' }).activities).toBe(0) // objective outside the module
  })

  it('an empty scope reports every rate as not available, never 0', async () => {
    const { st, m } = await twoModules()
    const v = scopedAnalytics(m, st.content, { module: st.content.objectives['3.1'].module, difficulty: 'hard' })
    expect(v.activities).toBe(0)
    expect(v.submissions).toEqual([])
    expect(v.primary.scr.every((r) => r.all.pct === null && r.independent.pct === null)).toBe(true)
    expect(v.primary.car).toEqual([])
    expect(v.primary.hlcr.pct).toBeNull()
    expect(v.primary.arc.value).toBeNull()
    expect(v.primary.rta.pct).toBeNull()
    expect(v.supplementary.independentCompletion.pct).toBeNull()
    expect(v.supplementary.hintDependency.meanHints).toBeNull()
    expect(v.supplementary.abandonment.pct).toBeNull()
    expect(v.functional.pct).toBeNull()
  })

  it('by learning mode: practice, reinforcement and RTA use the recorded mode of each submission', async () => {
    const { st, check, m } = await transferred()
    expect(m.attempts.find((a) => a.activityId === check)!.context).toBe('remediation')
    expect(modeOf(m.attempts.findLast((a) => a.activityId === '2.2-E1')!, st.content)).toBe('reinforcement') // the resumed try
    const rein = scopedAnalytics(m, st.content, { mode: 'reinforcement' })
    expect(rein.submissions.every((a) => ['remediation', 'integration', 'resume'].includes(a.context))).toBe(true)
    expect(rein.primary.rta).toMatchObject({ n: 1, d: 1, pct: 100 })
    expect(rein.quickCheckAnswers).toBe(1)
    const practice = scopedAnalytics(m, st.content, { mode: 'practice' })
    expect(practice.submissions.every((a) => a.context === 'practice')).toBe(true)
    expect(practice.primary.rta.d).toBe(0)
    expect(practice.quickCheckAnswers).toBe(0)
    expect(notApplicable({ mode: 'practice' }).rta).toMatch(/reinforcement/)
    // 2.2-E1 failed in practice and was completed when resumed: in both scopes, classified on its whole history
    expect(practice.primary.scr.find((r) => r.module === st.content.objectives['2.2'].module)!.all).toMatchObject({ n: 3, d: 3 })
    // RTA follows the transfer activity's objective and the try's time
    expect(scopedAnalytics(m, st.content, { objective: st.content.activities[check].objective }).primary.rta).toMatchObject({ n: 1, d: 1 })
    expect(scopedAnalytics(m, st.content, { objective: '1.1' }).primary.rta.d).toBe(0)
    const tryTs = m.transfers[0].ts
    expect(scopedAnalytics(m, st.content, { to: tryTs }).primary.rta.d).toBe(0)
    expect(scopedAnalytics(m, st.content, { from: tryTs }).primary.rta).toMatchObject({ n: 1, d: 1 })
  })

  it('by learning mode: independent competency verification', async () => {
    const st = await newStudent()
    await answerDiagnostic(st, { '1.1': 'right' })
    const rec = recommend(await st.model(), st.content)
    expect(rec.kind).toBe('verification')
    await submit(st, rec.activityId!)
    const m = await st.model()
    expect(scopedAnalytics(m, st.content, { mode: 'verification' }).activities).toBe(1)
    expect(scopedAnalytics(m, st.content, { mode: 'practice' }).activities).toBe(0)
    // skill-check items belong to no learning mode: counted for all modes only
    expect(scopedAnalytics(m, st.content, {}).skillCheckAnswers).toBeGreaterThan(0)
    expect(scopedAnalytics(m, st.content, { mode: 'verification' }).supplementary.conceptual.all.pct).toBeNull()
    expect(scopedAnalytics(m, st.content, { objective: '1.1' }).supplementary.conceptual.diagnostic).toMatchObject({ pct: 100 })
    expect(notApplicable({ mode: 'verification' }).conceptual).toMatch(/no learning mode/)
  })

  it('integrated challenges are a mode of their own, apart from the objective-level indicators', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5']) await applyObjective(st, so)
    await submit(st, 'IC-1a', starter('IC-1a'))
    await submit(st, 'IC-1a')
    const m = await st.model()
    expect(m.attempts.filter((a) => a.activityId === 'IC-1a').every((a) => a.context === 'practice')).toBe(true) // recorded as practice
    const ic = scopedAnalytics(m, st.content, { mode: 'challenge' })
    expect(ic.supplementary.skillIntegration.all).toEqual({ n: 1, d: 1, pct: 100 })
    expect(ic.primary.scr.every((r) => r.all.d === 0)).toBe(true)
    expect(notApplicable({ mode: 'challenge' }).objectiveLevel).toMatch(/counted separately/)
    const practice = scopedAnalytics(m, st.content, { mode: 'practice' })
    expect(practice.supplementary.skillIntegration.all.d).toBe(0)
    expect(practice.primary.scr.find((r) => r.module === 'functions')!.all).toEqual({ n: 10, d: 10, pct: 100 })
    expect(notApplicable({ mode: 'practice' }).challenges).toMatch(/integrated challenges only/)
  })

  it('by time: records are classified on the whole history; help before the period keeps an activity guided', async () => {
    const st = await newStudent()
    await st.s.tutor.hint({ activityId: '1.1-E2', level: 1 })
    await submit(st, '1.1-E2', starter('1.1-E2')) // Dec 1: a guided failure
    await submit(st, '1.1-M2') // Dec 2: completed independently
    await submit(st, '1.1-E2') // Dec 9: the pass, no help on this submission
    await submit(st, '1.1-M2', secondTry(starter('1.1-M2'))) // Dec 10: after completion, not a new attempt
    const m = retime(await st.model(), D(1), D(2), D(9), D(10))
    const w = periodBounds('custom', new Date(2026, 11, 11), '2026-12-08', '2026-12-10')!
    const v = scopedAnalytics(m, st.content, w)
    expect(v.activities).toBe(1) // 1.1-E2 only: 1.1-M2 was decided on Dec 2
    expect(v.submissions).toHaveLength(2)
    const scr = v.primary.scr.find((r) => r.module === 'functions')!
    expect(scr.guided).toEqual({ n: 1, d: 1, pct: 100 })
    expect(scr.independent.d).toBe(0)
    expect(v.primary.arc).toEqual({ unsuccessful: 1, completed: 1, value: 1 }) // the Dec 1 retry still counts
    // a research measurement window would drop the Dec 1 help (1.1-E2 independent) and count the review of 1.1-M2 as a new
    // unfinished attempt; the filter does neither
    expect(primaryIndicators(m, st.content, w).scr.find((r) => r.module === 'functions')!.independent).toEqual({ n: 1, d: 2, pct: 50 })
    // a period that ends before the pass: 1.1-E2 is not completed then
    const early = scopedAnalytics(m, st.content, periodBounds('custom', new Date(2026, 11, 11), '2026-12-01', '2026-12-02')!)
    expect(early.activities).toBe(2)
    expect(early.primary.scr.find((r) => r.module === 'functions')!.all).toEqual({ n: 1, d: 2, pct: 50 })
  })

  it('periods use calendar days and recorded times; custom ranges include both end dates', () => {
    const now = new Date(2026, 11, 11, 15, 30)
    const iso = (d: number, mo = 11) => new Date(2026, mo, d).toISOString()
    expect(periodBounds('all', now)).toEqual({})
    expect(periodBounds('today', now)).toEqual({ from: iso(11) })
    expect(periodBounds('7d', now)).toEqual({ from: iso(5) })
    expect(periodBounds('30d', now)).toEqual({ from: iso(12, 10) })
    expect(periodBounds('custom', now, '2026-12-05', '2026-12-07')).toEqual({ from: iso(5), to: iso(8) })
    expect(periodBounds('custom', now, '2026-12-05', '2026-12-05')).toEqual({ from: iso(5), to: iso(6) })
    expect(periodBounds('custom', now, '2026-12-05', '')).toEqual({ from: iso(5), to: undefined })
    expect(periodBounds('custom', now, '', '')).toEqual({ from: undefined, to: undefined })
    expect(periodBounds('custom', now, '2026-12-07', '2026-12-05')).toBeNull()
  })

  it('date boundaries: the first instant of the start date is in, the first instant after the end date is out', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2')
    const a = (await st.model()).attempts[0]
    const w = periodBounds('custom', new Date(2026, 11, 11), '2026-12-05', '2026-12-07')!
    const at = (ts: string) => inScope({ ...a, ts }, st.content, w)
    expect(at(new Date(2026, 11, 5, 0, 0, 0, 0).toISOString())).toBe(true)
    expect(at(new Date(2026, 11, 7, 23, 59, 59, 999).toISOString())).toBe(true)
    expect(at(new Date(2026, 11, 8, 0, 0, 0, 0).toISOString())).toBe(false)
    expect(at(new Date(2026, 11, 4, 23, 59, 59, 999).toISOString())).toBe(false)
  })

  it('identical resubmissions are listed but counted once in every scope', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2', starter('1.1-E2'))
    await submit(st, '1.1-E2', starter('1.1-E2')) // identical
    await submit(st, '1.1-E2')
    const v = scopedAnalytics(await st.model(), st.content, { module: 'functions', difficulty: 'easy' })
    expect(v.submissions).toHaveLength(3)
    expect(v.evidence.duplicates).toBe(1)
    expect(v.primary.arc).toEqual({ unsuccessful: 1, completed: 1, value: 1 })
  })

  it('RTA eligibility uses the full record: a check seen before its assignment stays not counted in any period', async () => {
    const st = await reinforcing()
    const rem = (await st.model()).remediation!
    const pool = practicePool(st.content, rem.subSkill, rem.originObjective, rem.originActivityId)
    await st.s.progress.append([...pool.own, ...pool.contextual].map((a) => ({ type: 'activity_opened' as const, payload: { activityId: a.id } })))
    await submit(st, recommend(await st.model(), st.content).activityId!)
    await submit(st, recommend(await st.model(), st.content).activityId!) // a seen activity: reported, not counted
    const m = await st.model()
    const since = { from: m.transfers[0].ts }
    expect(scopedAnalytics(m, st.content, since).primary.rta).toMatchObject({ d: 0, pct: null, notCounted: 1 })
    expect(scopedAnalytics(m, st.content, { ...since, mode: 'reinforcement' }).primary.rta).toMatchObject({ d: 0, notCounted: 1 })
  })

  it('formal assessment records never enter Learning Analytics', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2')
    const m = await st.model()
    const ids = FIXTURE_FORMS().flatMap((f) => f.tasks.map((t) => t.id))
    expect(ids.length).toBeGreaterThan(0)
    for (const id of ids) expect(st.content.activities[id]).toBeUndefined()
    const withFormal = { ...m, attempts: [...m.attempts, ...ids.map((id, k) => ({ ...m.attempts[0], eventId: `formal-${k}`, activityId: id }))] }
    for (const scope of [{}, { module: 'functions' as const }, { from: D(1) }]) {
      const a = scopedAnalytics(withFormal, st.content, scope), b = scopedAnalytics(m, st.content, scope)
      expect(a.submissions).toEqual(b.submissions)
      expect(a.primary).toEqual(b.primary)
      expect(a.supplementary).toEqual(b.supplementary)
    }
  })

  it('filtering never changes statuses, records, decisions, recommendations or progress', async () => {
    const { st, m } = await transferred()
    const snap = (x: LearnerModel) => JSON.stringify({ o: x.objectives, s: x.subSkills, r: x.remediation, rs: x.remediations, d: x.decisions, a: x.attempts, t: x.transfers, q: x.quickChecks, mc: x.misconceptions, p: [...x.passedActivities], f: [...x.firstSeen], ab: [...x.abandoned] })
    const before = snap(m)
    const rec = recommend(m, st.content)
    for (const scope of [{ module: 'functions' as const }, { objective: '2.2' as const }, { difficulty: 'hard' as const }, { mode: 'reinforcement' as const }, { mode: 'challenge' as const }, { from: D(1), to: D(2) }])
      scopedAnalytics(m, st.content, scope)
    expect(snap(m)).toBe(before)
    expect(recommend(m, st.content)).toEqual(rec)
    expect(snap(await st.model())).toBe(before) // nothing was recorded
  })
})

describe('RTA terminology', () => {
  const walk = (dir: string, out: string[] = []): string[] => {
    for (const n of readdirSync(dir)) {
      const p = join(dir, n)
      if (statSync(p).isDirectory()) walk(p, out)
      else if (/\.(tsx?|md)$/.test(n)) out.push(p)
    }
    return out
  }
  it('the app says Reinforcement Transfer Accuracy, never the outdated name', () => {
    for (const f of [...walk('src'), ...walk('e2e')]) expect(readFileSync(f, 'utf8'), f).not.toMatch(/retry transfer accuracy/i)
    expect(readFileSync('src/pages/Analytics.tsx', 'utf8')).toContain("['Reinforcement transfer accuracy', 'RTA'") // the indicator table row: name, then code
  })
})

