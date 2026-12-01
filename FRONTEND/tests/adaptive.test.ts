// Adaptive rules (§7, §9, §11), exercised through the real services, grader and engine.
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/content/bank'
import { STATUS_RANK, activityAccess, integrationPath, isUnlocked, learningPath, recommend, reinforcementPath } from '../src/adaptive'
import { answerDiagnostic, applyObjective, correctItemResponse, item, newStudent, submit, submitTwice, wrongItemResponse, type Student } from './helpers'

const wrongCode = (id: string) => ({ kind: 'code' as const, code: ACT[id].starter })
const status = async (st: Student, so: string) => (await st.model()).objectives[so as '1.1'].status

describe('competency status rules', () => {
  it('no single response changes a status by itself', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2')
    expect(await status(st, '1.1')).toBe('not_assessed')
    await submit(st, '1.1-E4')
    expect(await status(st, '1.1')).toBe('developing')
  })
  it('Applying Independently needs 2 different independent Medium/Hard passes; Demonstrated needs 2 Hard more', async () => {
    const st = await newStudent()
    await submit(st, '1.1-M1')
    expect(await status(st, '1.1')).toBe('not_assessed')
    await submit(st, '1.1-M1') // an identical resubmission is counted once: still one piece of evidence
    expect(await status(st, '1.1')).toBe('not_assessed')
    expect((await st.model()).attempts.at(-1)?.duplicate).toBe(true)
    await submit(st, '1.1-M2')
    expect(await status(st, '1.1')).toBe('applying')
    expect(isUnlocked(await st.model(), st.content, '1.2')).toBe(true)
    await submit(st, '1.1-H1')
    await submit(st, '1.1-H2')
    expect(await status(st, '1.1')).toBe('demonstrated')
  })
  it('passing with hints counts as guided, never as independent', async () => {
    const st = await newStudent()
    await st.s.tutor.hint({ activityId: '1.1-M3', level: 1 })
    await submit(st, '1.1-M3')
    await submit(st, '1.1-M4')
    const m = await st.model()
    expect(m.attempts[0].guided).toBe(true)
    expect(m.attempts[1].independent).toBe(true)
    expect(m.objectives['1.1'].status).toBe('developing')
    expect(m.decisions.some((d) => d.kind === 'guided_success')).toBe(true)
  })
  it('Hard practice allows the Level 1 hint only (Table 15), and no tutor questions', async () => {
    const st = await newStudent()
    expect((await st.s.tutor.hint({ activityId: '1.1-H1', level: 1 })).hint.level).toBe(1)
    await expect(st.s.tutor.hint({ activityId: '1.1-H1', level: 2 })).rejects.toThrow(/Level 1/)
    await expect(st.s.tutor.ask({ activityId: '1.1-H1', question: 'now' })).rejects.toThrow(/Hard/)
    await expect(st.s.tutor.hint({ activityId: '1.1-M1', level: 3 })).rejects.toThrow(/not available/)
  })
})

describe('difficulty adapts to demonstrated competency', () => {
  it('raises after 2 independent successes and lowers after 2 failures, with explanation and walkthrough', async () => {
    const st = await newStudent()
    expect((await st.model()).objectives['1.1'].recommendedDifficulty).toBe('easy')
    await submit(st, '1.1-E2')
    await submit(st, '1.1-E4')
    let m = await st.model()
    expect(m.objectives['1.1'].recommendedDifficulty).toBe('medium')
    expect(m.decisions.map((d) => d.kind)).toEqual(expect.arrayContaining(['increase_difficulty', 'reduce_assistance']))
    await submit(st, '1.1-M1', wrongCode('1.1-M1'))
    await submit(st, '1.1-M3', wrongCode('1.1-M3'))
    m = await st.model()
    expect(m.objectives['1.1'].recommendedDifficulty).toBe('easy')
    expect(m.decisions.map((d) => d.kind)).toEqual(expect.arrayContaining(['easier_activities', 'explain_concept', 'interactive_demo']))
  })
})

describe('regression after Applying Independently', () => {
  it('two first-try failures flag Needs Reinforcement, lock dependents, and two independent successes clear it', async () => {
    const st = await newStudent()
    await applyObjective(st, '1.1')
    expect(isUnlocked(await st.model(), st.content, '1.2')).toBe(true)
    await submit(st, '1.1-M3', wrongCode('1.1-M3'))
    await submit(st, '1.1-M4', wrongCode('1.1-M4'))
    let m = await st.model()
    expect(m.objectives['1.1'].status).toBe('needs_reinforcement')
    expect(isUnlocked(m, st.content, '1.2')).toBe(false)
    expect(recommend(m, st.content).objective).toBe('1.1')
    await submit(st, '1.1-M3')
    await submit(st, '1.1-M4')
    m = await st.model()
    expect(m.objectives['1.1'].status).toBe('applying')
    expect(isUnlocked(m, st.content, '1.2')).toBe(true)
  })
})

describe('diagnostic sets starting points only', () => {
  it('never marks a skill as mastered, even when every item is right', async () => {
    const st = await newStudent()
    await answerDiagnostic(st, { '1.1': 'right', '1.2': 'right', '1.3': 'right' })
    const m = await st.model()
    for (const r of Object.values(m.objectives)) expect(STATUS_RANK[r.status]).toBeLessThan(3)
    expect(m.objectives['1.1'].diagnostic?.strong).toBe(true)
    expect(m.objectives['1.1'].recommendedDifficulty).toBe('hard')
  })
  it('strong evidence fast-tracks verification: two unseen activities (one Hard) go straight to Demonstrated (Table 17)', async () => {
    const st = await newStudent()
    await answerDiagnostic(st, { '1.1': 'right' })
    const rec = recommend(await st.model(), st.content)
    expect(rec.kind).toBe('verification')
    expect(st.content.activities[rec.activityId!].difficulty).toBe('hard')
    await submit(st, rec.activityId!)
    expect(await status(st, '1.1')).not.toBe('demonstrated') // one activity is not enough
    await submit(st, recommend(await st.model(), st.content).activityId!)
    const m = await st.model()
    expect(m.objectives['1.1'].status).toBe('demonstrated')
    expect(m.objectives['1.1'].verification).toMatchObject({ fastTrack: true, activities: expect.arrayContaining([rec.activityId]) })
    expect(m.decisions.some((d) => d.kind === 'verification' && /passed/.test(d.reason))).toBe(true)
  })
  it('“I haven’t learned this yet” is not evidence of a weakness', async () => {
    const st = await newStudent()
    await answerDiagnostic(st, { '1.1': 'skip' })
    expect(await status(st, '1.1')).toBe('not_assessed')
  })
})

describe('paths differ by student', () => {
  it('Student A (knows 1.1/1.2, weak 1.4) works on 1.4 before 1.3; Student B (weak 1.1/1.2) starts with foundations', async () => {
    const A = await newStudent('Student A')
    await answerDiagnostic(A, { '1.1': 'right', '1.2': 'right', '1.4': 'wrong' })
    for (let i = 0; i < 4; i++) await submit(A, recommend(await A.model(), A.content).activityId!) // verifies 1.1, then 1.2 (two unseen each)
    const mA = await A.model()
    expect(mA.objectives['1.1'].status).toBe('demonstrated')
    expect(mA.objectives['1.2'].status).toBe('demonstrated')
    expect(recommend(mA, A.content).objective).toBe('1.4')
    const pathA = learningPath(mA, A.content)
    expect(pathA.find((p) => p.objective === '1.4')!.priority).toBeLessThan(pathA.find((p) => p.objective === '1.3')!.priority!)
    expect(pathA.find((p) => p.objective === '1.1')!.skipped).toBe(true)

    const B = await newStudent('Student B')
    await answerDiagnostic(B, { '1.1': 'wrong', '1.2': 'wrong' })
    const mB = await B.model()
    const recB = recommend(mB, B.content)
    expect(recB.objective).toBe('1.1')
    expect(B.content.activities[recB.activityId!].difficulty).toBe('easy')
    expect(mB.objectives['1.1'].status).toBe('needs_development')
  })
})

describe('trace and predict: no reveal', () => {
  it('after two wrong predictions the answer counts as revealed: a later pass is guided; a different trace activity can still be independent', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E1', { kind: 'trace', lines: ['x'] })
    await submit(st, '1.1-E1', { kind: 'trace', lines: ['y'] })
    let m = await st.model()
    expect(m.revealed.has('1.1-E1')).toBe(true)
    await submit(st, '1.1-E1')
    m = await st.model()
    expect(m.attempts.at(-1)!.passed).toBe(true)
    expect(m.attempts.at(-1)!.independent).toBe(false)
    await submit(st, '1.1-E4')
    m = await st.model()
    expect(m.attempts.at(-1)!.independent).toBe(true)
  })
  it('memory activities follow the same predict-first rules (visualizer after a fail makes the pass guided)', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3']) await applyObjective(st, so) // 1.5 needs 1.3
    expect(ACT['1.5-E1'].kind).toBe('memory')
    await submit(st, '1.5-E1', { kind: 'memory', cells: { count: '101' } })
    await st.s.progress.append([{ type: 'assist', payload: { activityId: '1.5-E1', kind: 'visualizer', source: 'student' } }])
    await submit(st, '1.5-E1')
    const m = await st.model()
    expect(m.attempts.at(-1)!.passed).toBe(true)
    expect(m.attempts.at(-1)!.guided).toBe(true)
  })
  it('two wrong memory predictions reveal the answer, so a later pass is not independent', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3']) await applyObjective(st, so)
    await submit(st, '1.5-E1', { kind: 'memory', cells: { count: '101' } })
    await submit(st, '1.5-E1', { kind: 'memory', cells: { count: '100' } })
    let m = await st.model()
    expect(m.revealed.has('1.5-E1')).toBe(true)
    await submit(st, '1.5-E1')
    m = await st.model()
    expect(m.attempts.at(-1)!.independent).toBe(false)
  })
  it('using the visualizer before a correct prediction makes the attempt guided', async () => {
    const st = await newStudent()
    await st.s.progress.append([{ type: 'assist', payload: { activityId: '1.1-E4', kind: 'visualizer', source: 'student' } }])
    await submit(st, '1.1-E4')
    expect((await st.model()).attempts.at(-1)!.guided).toBe(true)
  })
})

const C_CODE = (code: string) => ACT['2.2-E1'].starter.replace('// Write the function call and store the previous score in a variable named old\n', `// Write the function call and store the previous score in a variable named old\n    ${code}\n`)

describe('strict cross-module remediation', () => {
  async function confirmedC() {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']) await applyObjective(st, so)
    await submitTwice(st, '2.2-E1', { kind: 'code', code: C_CODE('int old = update(score);') })
    const rem = (await st.model()).remediation!
    await st.s.evaluation.evaluateItem({ itemId: rem.quickCheck.items[0], response: wrongItemResponse(item(rem.quickCheck.items[0])), remediationId: rem.id })
    return st
  }
  it('while reinforcing, the original challenge cannot be submitted and unrelated objectives are closed', async () => {
    const st = await confirmedC()
    const m = await st.model()
    expect(m.remediation!.stage).toBe('reinforce')
    expect(activityAccess(m, st.content, '2.2-E1')).toMatchObject({ allowed: true, readOnly: true, context: null })
    await expect(submit(st, '2.2-E1')).rejects.toThrow(/read-only|Cannot submit/)
    // the server side refuses too (contract E1: 403 for a locked activity), even if a client skipped its own check
    await expect(st.s.evaluation.evaluate({ activityId: '2.2-E1', submission: { kind: 'code', code: ACT['2.2-E1'].ref }, context: 'practice' })).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN', details: { reason: 'ACTIVITY_LOCKED' } })
    await expect(st.s.evaluation.evaluate({ activityId: '1.6-E1', submission: { kind: 'trace', lines: ['1'] }, context: 'practice' })).rejects.toMatchObject({ status: 403 })
    expect(activityAccess(m, st.content, '1.6-E1').allowed).toBe(false)
    for (const dep of ['2.1', '2.2', '2.3', '2.4', '2.5', '2.6', '2.7', '2.8', '3.2', '3.3', '3.4', '3.5']) expect(isUnlocked(m, st.content, dep as '2.1'), dep).toBe(false)
  })
  it('a reinforcement activity stays open after it is passed (its feedback must stay visible)', async () => {
    const st = await confirmedC()
    const first = reinforcementPath(await st.model(), st.content)[0]
    await submit(st, first.id)
    const m = await st.model()
    expect(m.remediation!.achieved).toBe(1)
    expect(activityAccess(m, st.content, first.id)).toMatchObject({ allowed: true, readOnly: false, context: 'remediation' })
  })
  it('prefers contextualized practice when the skill was applied in isolation before', async () => {
    const st = await confirmedC()
    const m = await st.model()
    expect(m.remediation!.contextual).toBe(true)
    const path = reinforcementPath(m, st.content)
    expect(path.length).toBeGreaterThanOrEqual(2)
    expect(path[0].objective).toBe('2.2')
    expect(path.every((a) => a.id !== '2.2-E1')).toBe(true)
  })
  it('if the resumed challenge still fails on the same sub-skill, integration practice comes next, then the challenge reopens', async () => {
    const st = await confirmedC()
    for (let i = 0; i < 2; i++) await submit(st, recommend(await st.model(), st.content).activityId!)
    expect((await st.model()).remediation!.stage).toBe('resume')
    // the same mistake in a new submission (an identical one would be counted once)
    await submit(st, '2.2-E1', { kind: 'code', code: C_CODE('int old = update(score); // resumed') })
    let m = await st.model()
    expect(m.remediation!.stage).toBe('integration')
    const practice = integrationPath(m, st.content)
    expect(practice.length).toBeGreaterThan(0)
    expect(recommend(m, st.content).kind).toBe('integration')
    await submit(st, practice[0].id)
    m = await st.model()
    expect(m.remediation!.stage).toBe('resume')
    await submit(st, '2.2-E1')
    m = await st.model()
    expect(m.remediation).toBeNull()
    expect(m.remediations.at(-1)!.outcome).toMatch(/Integrated competency confirmed/)
  })
  it('passing the quick check (a slip) needs every item right', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']) await applyObjective(st, so)
    await submitTwice(st, '2.2-E1', { kind: 'code', code: C_CODE('update(&score);') })
    const rem = (await st.model()).remediation!
    expect(rem.subSkill).toBe('1.4.store-return')
    // one dedicated quick-check item plus one diagnostic item on the same sub-skill
    expect(rem.quickCheck.items).toEqual(['q-1.4.store-return', 'd1.4b'])
    await st.s.evaluation.evaluateItem({ itemId: 'q-1.4.store-return', response: correctItemResponse(item('q-1.4.store-return')), remediationId: rem.id })
    expect((await st.model()).remediation!.stage).toBe('confirm')
    await st.s.evaluation.evaluateItem({ itemId: 'd1.4b', response: correctItemResponse(item('d1.4b')), remediationId: rem.id })
    const m = await st.model()
    expect(m.remediation).toBeNull()
    expect(m.remediations.at(-1)!.stage).toBe('slip')
  })
})
