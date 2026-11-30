// Adaptive rules R4, R14 and R12 (item 6; proposal Table 12).
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/content/bank'
import { activityAccess, hintCap, recommend, reinforcementCheck } from '../src/adaptive'
import type { Submission } from '../src/services/api/types'
import { applyObjective, item, newStudent, secondTry, submit, submitTwice, wrongItemResponse } from './helpers'

type St = Awaited<ReturnType<typeof newStudent>>
const hint = (st: St, activityId: string, level: 1 | 2 | 3) => st.s.tutor.hint({ activityId, level })
const cap = async (st: St, id: string) => hintCap(await st.model(), st.content, id)

describe('R4: reduce instructional assistance', () => {
  it('a success with a level 2 or 3 hint keeps the level and lowers the next activity’s maximum by one', async () => {
    const st = await newStudent()
    await hint(st, '1.1-E2', 1)
    await hint(st, '1.1-E2', 2)
    await submit(st, '1.1-E2')
    const m = await st.model()
    expect(m.objectives['1.1'].recommendedDifficulty).toBe('easy') // stays at the same level
    expect(m.objectives['1.1'].assistanceLimit).toMatchObject({ lower: true, levelOne: false })
    expect(await cap(st, '1.1-E4')).toBe(2) // Easy: 3 → 2
    expect(await cap(st, '1.1-M3')).toBe(1) // Medium: 2 → 1
    await expect(hint(st, '1.1-E4', 3)).rejects.toMatchObject({ status: 403 }) // the server side refuses too (T1)
    await submit(st, '1.1-E4') // the next activity is completed
    expect(await cap(st, '1.1-E5')).toBe(3)
  })
  it('a level 1 hint does not trigger it', async () => {
    const st = await newStudent()
    await hint(st, '1.1-E2', 1)
    await submit(st, '1.1-E2')
    expect((await st.model()).objectives['1.1'].assistanceLimit).toBeUndefined()
  })
})

describe('R14: excessive hint dependency', () => {
  it('three of the last four successes guided: the playground is recommended and the next activity allows Level 1 only', async () => {
    const st = await newStudent()
    for (const id of ['1.1-E2', '1.1-M1', '1.1-M2']) { await hint(st, id, 1); await submit(st, id) }
    const m = await st.model()
    expect(m.objectives['1.1'].assistanceLimit).toMatchObject({ levelOne: true })
    expect(recommend(m, st.content)).toMatchObject({ kind: 'playground', route: '/labs/functions/proto', objective: '1.1' })
    expect(await cap(st, '1.1-E4')).toBe(1)
    await st.s.progress.append([{ type: 'lab_run', payload: { module: 'functions', experimentId: 'proto' } }])
    expect(recommend(await st.model(), st.content).kind).not.toBe('playground')
    expect(await cap(st, '1.1-E4')).toBe(1) // the cap stays until the next activity is completed
  })
})

describe('R12: limit remediation cycles (a cycle = a short round, then one unseen check without help)', () => {
  const wrong = (id: string, n: number): Submission => {
    const k = ACT[id].kind
    return k === 'trace' ? { kind: 'trace', lines: [`nope ${n}`] } : k === 'memory' ? { kind: 'memory', cells: { x: `${n}` } } : k === 'build' ? { kind: 'build', tokens: [`t${n}`] } : { kind: 'code', code: `${ACT[id].starter}
// try ${n}` }
  }
  const mistake: Submission = { kind: 'code', code: ACT['2.2-E1'].starter.replace('// Write the function call and store the previous score in a variable named old\n', '// Write the function call and store the previous score in a variable named old\n    int old = update(score);\n') }
  async function confirmed() {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']) await applyObjective(st, so)
    await submitTwice(st, '2.2-E1', mistake)
    const rem = (await st.model()).remediation!
    await st.s.evaluation.evaluateItem({ itemId: rem.quickCheck.items[0], response: wrongItemResponse(item(rem.quickCheck.items[0])), remediationId: rem.id })
    return st
  }
  const next = async (st: St) => recommend(await st.model(), st.content).activityId!
  /** One cycle: pass the round's practice activity, then fail (or pass) the check. */
  async function cycle(st: St, passCheck: boolean, n: number) {
    await submit(st, await next(st)) // the round: one passed activity (hints would be fine)
    const m = await st.model()
    expect(m.remediation).toMatchObject({ stage: 'reinforce', phase: 'check' })
    const check = await next(st)
    expect(reinforcementCheck(m, st.content, check)).toBe(true)
    expect(m.firstSeen.has(check)).toBe(false) // unseen
    expect(await cap(st, check)).toBe(0) // no help on the check
    await expect(st.s.tutor.ask({ activityId: check, question: 'now' })).rejects.toMatchObject({ status: 403 })
    await submit(st, check, passCheck ? undefined : wrong(check, n))
  }
  it('a passed check verifies the reinforcement and reopens the challenge (R11)', async () => {
    const st = await confirmed()
    await cycle(st, false, 1)
    expect((await st.model()).remediation).toMatchObject({ stage: 'reinforce', phase: 'practice', failedCycles: 1 })
    await cycle(st, true, 2)
    expect((await st.model()).remediation).toMatchObject({ stage: 'resume', failedCycles: 1 })
    expect((await st.model()).remediation!.cycleLimit).toBeUndefined()
  })
  it('two failed cycles: the instructor is flagged, the challenge reopens, and a further failure releases it', async () => {
    const st = await confirmed()
    await cycle(st, false, 1)
    await cycle(st, false, 2)
    let m = await st.model()
    expect(m.remediation).toMatchObject({ stage: 'resume', cycleLimit: true, failedCycles: 2 })
    expect(m.decisions.filter((d) => d.kind === 'instructor_consultation')).toHaveLength(1)
    expect(recommend(m, st.content).reason).toMatch(/talking with your instructor/)
    await submit(st, '2.2-E1', secondTry(secondTry(mistake))) // a new try that fails again on the same sub-skill
    m = await st.model()
    expect(m.remediation).toBeNull()
    expect(m.remediations.at(-1)).toMatchObject({ stage: 'released', cycleLimit: true })
    expect(activityAccess(m, st.content, '2.2-E1')).toMatchObject({ allowed: true, readOnly: false, context: 'practice' })
  })
})
