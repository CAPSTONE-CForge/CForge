// Technical validation on scripted learner cases (proposal Table 56, RQ4c): each case is replayed through the reference
// server, the grader and the adaptive engine, and the engine's decisions must match the expected ones.
import { describe, expect, it } from 'vitest'
import { recommend } from '../src/adaptive'
import { createReferenceServices } from './support/reference-server'
import { E_SECOND_TRY, LEARNER_CASES, learnerFor, type CaseId } from './support/learner-cases'

async function replay(id: CaseId) {
  const s = createReferenceServices()
  await s.auth.register({ displayName: `Learner ${id}`, email: `learner-${id.toLowerCase()}@example.com`, password: 'password123' })
  const l = await learnerFor(s)
  const route = await LEARNER_CASES[id].build(l)
  return { s, l, route, m: await l.model() }
}
const draft = async (s: Awaited<ReturnType<typeof replay>>['s'], id: string) => (await s.progress.drafts()).find((d) => d.activityId === id)?.code

describe('scripted learner cases', () => {
  it('A: strong 1.1/1.2 are fast-tracked to Demonstrated by verification, and weak 1.4 is recommended before 1.3', async () => {
    const { l, route, m } = await replay('A')
    expect(route).toBe('/')
    for (const o of ['1.1', '1.2'] as const) expect(m.objectives[o]).toMatchObject({ status: 'demonstrated', verification: { fastTrack: true } })
    expect(m.objectives['1.4'].status).toBe('needs_development')
    expect(recommend(m, l.content).objective).toBe('1.4')
  })
  it('B: Easy → Medium after two independent successes, back to Easy after two Medium failures, with an explanation and a demonstration', async () => {
    const { route, m } = await replay('B')
    expect(route).toBe('/so/1.4')
    expect(m.decisions.filter((d) => d.objective === '1.4').map((d) => d.kind)).toEqual(expect.arrayContaining(['increase_difficulty', 'easier_activities', 'explain_concept', 'interactive_demo']))
    expect(m.objectives['1.4'].recommendedDifficulty).toBe('easy')
    expect(m.remediation).toBeNull()
  })
  it.each([
    ['C', 'int old = update(score);', '3.1.address-of'],
    ['D', 'update(&score);', '1.4.store-return'],
  ] as const)('%s: the first mistake is a 2.2 mistake; the second try with the same mistake opens the quick check', async (id, line, subSkill) => {
    const { s, l, route, m } = await replay(id)
    expect(route).toBe('/activity/2.2-E1')
    expect(m.objectives['3.1'].status).toBe('applying')
    expect(m.objectives['2.1'].status).toBe('applying')
    expect(m.remediation).toBeNull()
    expect(m.decisions.at(-1)!.kind).toBe('continue_practice')
    const code = await draft(s, '2.2-E1')
    expect(code).toContain(line)
    const mm = await l.model()
    await s.evaluation.evaluate({ activityId: '2.2-E1', submission: { kind: 'code', code: code! }, context: 'practice' })
    expect(mm.remediation).toBeNull()
    expect((await l.model()).remediation).toMatchObject({ stage: 'confirm', subSkill })
  })
  it('E: every technical objective demonstrated; the mixed problem fails on one tagged sub-skill and only that one is revisited', async () => {
    const { s, l, route, m } = await replay('E')
    expect(route).toBe('/activity/2.7-M1')
    for (const o of ['1.1', '1.6', '3.5', '2.2', '2.6'] as const) expect(m.objectives[o].status).toBe('demonstrated')
    expect(m.attempts.at(-1)!.diagnosis).toMatchObject({ status: 'identified', subSkill: '2.2.write-through-param', signal: 'test' })
    expect(m.remediation).toBeNull() // first occurrence: a 2.7 mistake for now
    expect(await draft(s, '2.7-M1')).toBe(E_SECOND_TRY)
    await s.evaluation.evaluate({ activityId: '2.7-M1', submission: { kind: 'code', code: E_SECOND_TRY }, context: 'practice' })
    expect((await l.model()).remediation).toMatchObject({ stage: 'confirm', subSkill: '2.2.write-through-param', originActivityId: '2.7-M1' })
  })
})
