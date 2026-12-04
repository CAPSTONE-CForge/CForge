// Integrated programming challenges IC-1 to IC-5 (item 8; proposal Table 18 and R10).
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/content/bank'
import { CHALLENGES } from '../src/content/challenges'
import { activityAccess, challengeDone, challengeProgress, hintCap, overall, primaryIndicators, recommend, reinforcementPath } from '../src/adaptive'
import type { Submission } from '../src/services/api/types'
import { applyObjective, correctItemResponse, item, newStudent, secondTry, submit, wrongItemResponse } from './helpers'

type St = Awaited<ReturnType<typeof newStudent>>
const snapshot = async (st: St) => { const m = await st.model(); return st.content.sequence.map((o) => [o, m.objectives[o].status, m.objectives[o].recommendedDifficulty]) }

describe('integrated challenges (Table 18)', () => {
  it('15 challenges, three per category, apart from the 207 released activities', async () => {
    const st = await newStudent()
    expect(st.catalog.activities).toHaveLength(207)
    expect(st.catalog.challenges).toHaveLength(15)
    for (const cat of ['IC-1', 'IC-2', 'IC-3', 'IC-4', 'IC-5']) expect(CHALLENGES.filter((c) => c.challenge?.category === cat)).toHaveLength(3)
    expect(overall(await st.model(), st.content).total).toBe(207)
    expect(st.content.byObjective['2.7'].some((a) => a.challenge)).toBe(false)
  })
  it('R10: a category opens when every objective it needs is at Applying Independently', async () => {
    const st = await newStudent()
    expect(activityAccess(await st.model(), st.content, 'IC-1a')).toMatchObject({ allowed: false })
    expect(activityAccess(await st.model(), st.content, 'IC-1a').reason).toMatch(/SO 1\.3, SO 1\.4, SO 1\.5 are at Applying Independently/)
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5']) await applyObjective(st, so)
    const m = await st.model()
    expect(activityAccess(m, st.content, 'IC-1a')).toMatchObject({ allowed: true, context: 'practice' })
    expect(challengeProgress(m, st.content).find((p) => p.category.id === 'IC-1')!.missing).toEqual([])
    expect(activityAccess(m, st.content, 'IC-2a').allowed).toBe(false) // needs 3.1 too
  })
  it('a challenge never changes an objective’s status, difficulty or the 207-based counts', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5']) await applyObjective(st, so)
    const before = await snapshot(st)
    const scr = primaryIndicators(await st.model(), st.content).scr
    expect(hintCap(await st.model(), st.content, 'IC-1a')).toBe(1) // Hard practice (Table 15)
    await submit(st, 'IC-1a', { kind: 'code', code: ACT['IC-1a'].starter })
    await submit(st, 'IC-1a')
    const m = await st.model()
    expect(await snapshot(st)).toEqual(before)
    expect(challengeDone(m, 'IC-1a')).toBe(true)
    expect(overall(m, st.content).completed).toBe(10) // the ten Medium passes, not the challenge
    expect(primaryIndicators(m, st.content).scr).toEqual(scr)
  })
  it('a failure is traced to the combined skill; the repeat opens the quick check; a slip offers another challenge of the same category', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1', '2.2']) await applyObjective(st, so)
    // the caller's temperature is never changed through the pointer
    const wrong: Submission = { kind: 'code', code: 'int nudge(int *temp, int delta, int lo, int hi) {\n    int before = *temp;\n    int next = before + delta;\n    if (next < lo) next = lo;\n    if (next > hi) next = hi;\n    return next - before;\n}\n' }
    await submit(st, 'IC-3a', wrong)
    let m = await st.model()
    const sub = m.attempts.at(-1)!.diagnosis.subSkill
    expect(sub && st.content.subSkills[sub].objective).toMatch(/^(2\.2|3\.1|1\.4|2\.1)$/)
    expect(m.remediation).toBeNull() // the skill was applied before: first occurrence
    await submit(st, 'IC-3a', secondTry(wrong))
    m = await st.model()
    expect(m.remediation).toMatchObject({ stage: 'confirm', originActivityId: 'IC-3a' })
    // the repair item's answer is its corrected line (*p = 10;)
    const answer = (id: string) => (id === 'q-2.2.write-through-param' ? { kind: 'repair' as const, line: '    *p = 10;' } : correctItemResponse(item(id)))
    for (const id of m.remediation!.quickCheck.items) await st.s.evaluation.evaluateItem({ itemId: id, response: answer(id), remediationId: m.remediation!.id })
    m = await st.model()
    expect(m.remediations.at(-1)!.stage).toBe('slip')
    expect(recommend(m, st.content)).toMatchObject({ kind: 'integrated', activityId: expect.stringMatching(/^IC-3[bc]$/) })
  })
})

describe('remediation after a challenge (Part E, step 6)', () => {
  it('reinforces the objective the quick check confirmed, with its own activities; the anchor is for display only', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1', '2.2']) await applyObjective(st, so)
    const wrong: Submission = { kind: 'code', code: 'int nudge(int *temp, int delta, int lo, int hi) {\n    int before = *temp;\n    int next = before + delta;\n    if (next < lo) next = lo;\n    if (next > hi) next = hi;\n    return next - before;\n}\n' }
    await submit(st, 'IC-3a', wrong)
    await submit(st, 'IC-3a', secondTry(wrong))
    let m = await st.model()
    const rem = m.remediation!
    await st.s.evaluation.evaluateItem({ itemId: rem.quickCheck.items[0], response: wrongItemResponse(item(rem.quickCheck.items[0])), remediationId: rem.id })
    m = await st.model()
    expect(m.remediation).toMatchObject({ stage: 'reinforce', originActivityId: 'IC-3a' })
    const weak = m.remediation!.objective
    expect(weak).not.toBe(st.content.activities['IC-3a'].objective) // not the anchor (SO 2.8)
    const path = reinforcementPath(m, st.content, true)
    expect(path.length).toBeGreaterThan(0)
    expect(path.every((a) => a.objective === weak && !a.challenge)).toBe(true)
    expect(m.misconceptions.some((r) => r.objective === weak && r.state === 'supported')).toBe(true)
  })
})
