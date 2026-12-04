// Test scenarios A–E (tests/support/scenarios.ts) are built by replaying real submissions through the grader and engine.
import { describe, expect, it } from 'vitest'
import { recommend } from '../src/adaptive'
import { E_SECOND_TRY, seedScenario } from './support/scenarios'
import { newStudent, submit } from './helpers'

const draft = async (st: Awaited<ReturnType<typeof newStudent>>, id: string) => (await st.s.progress.drafts()).find((d) => d.activityId === id)?.code

describe('scenarios A, B and E', () => {
  it('A: strong 1.1–1.3 are fast-tracked to Demonstrated by verification, and weak 1.5 is prioritized before 1.4', async () => {
    const st = await newStudent()
    expect(await seedScenario(st, 'A')).toBe('/')
    const m = await st.model()
    for (const o of ['1.1', '1.2', '1.3'] as const) expect(m.objectives[o]).toMatchObject({ status: 'demonstrated', verification: { fastTrack: true } })
    expect(m.objectives['1.5'].status).toBe('needs_development')
    expect(recommend(m, st.content).objective).toBe('1.5')
  })
  it('B: Easy → Medium after two independent successes, back to Easy after two failed Medium activities', async () => {
    const st = await newStudent()
    expect(await seedScenario(st, 'B')).toBe('/so/1.4')
    const m = await st.model()
    const kinds = m.decisions.filter((d) => d.objective === '1.4').map((d) => d.kind)
    expect(kinds).toEqual(expect.arrayContaining(['increase_difficulty', 'easier_activities', 'explain_concept', 'interactive_demo']))
    expect(m.objectives['1.4'].recommendedDifficulty).toBe('easy')
    expect(m.remediation).toBeNull()
  })
  it('E: all technical objectives demonstrated; the mixed problem fails on one tagged sub-skill and only that one is revisited', async () => {
    const st = await newStudent()
    expect(await seedScenario(st, 'E')).toBe('/activity/2.7-M1')
    let m = await st.model()
    for (const o of ['1.1', '1.6', '3.5', '2.2', '2.6']) expect(m.objectives[o as '1.1'].status).toBe('demonstrated')
    const me = (await st.s.auth.current())!
    expect(st.s.db.evaluations(me.id).at(-1)!.diagnosis).toMatchObject({ status: 'identified', subSkill: '2.2.write-through-param', signal: 'test' })
    expect(m.remediation).toBeNull() // first occurrence: a 2.7 mistake for now
    expect(await draft(st, '2.7-M1')).toBe(E_SECOND_TRY) // the editor holds a second try with the same mistake
    await submit(st, '2.7-M1', { kind: 'code', code: E_SECOND_TRY })
    m = await st.model()
    expect(m.remediation).toMatchObject({ stage: 'confirm', subSkill: '2.2.write-through-param', originActivityId: '2.7-M1' })
  })
})

describe('scenarios C and D', () => {
  it.each([
    ['C', 'int old = update(score);', '3.1.address-of'],
    ['D', 'update(&score);', '1.4.store-return'],
  ] as const)('scenario %s: replayed history, then the repeated mistake opens the quick check', async (id, line, subSkill) => {
    const st = await newStudent()
    expect(await seedScenario(st, id)).toBe('/activity/2.2-E1')
    let m = await st.model()
    expect(m.objectives['3.1'].status).toBe('applying')
    expect(m.objectives['2.1'].status).toBe('applying')
    // the replayed first mistake was treated as a 2.2 mistake, and the draft holds it for the user
    expect(m.remediation).toBeNull()
    expect(m.decisions.at(-1)!.kind).toBe('continue_practice')
    const code = (await draft(st, '2.2-E1'))!
    expect(code).toContain(line)
    await submit(st, '2.2-E1', { kind: 'code', code })
    m = await st.model()
    expect(m.remediation).toMatchObject({ stage: 'confirm', subSkill })
  })
})
