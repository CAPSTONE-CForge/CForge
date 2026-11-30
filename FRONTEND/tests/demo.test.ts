// Demo scenarios are built by replaying real submissions through the store, grader and engine.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { boot, getState, submit } from '../src/state/store'
import { E_SECOND_TRY, launchDemo } from '../src/demo/scenarios'
import { recommend } from '../src/adaptive'

// demos replay the reference solutions, which only demo mode has; a local .env in API mode must not change that
beforeAll(() => { vi.stubEnv('VITE_API_MODE', 'mock') })

describe('demo scenarios A, B and E', () => {
  it('A: strong 1.1/1.2 are fast-tracked to Demonstrated by verification, and weak 1.4 is prioritized before 1.3', async () => {
    await boot()
    expect(await launchDemo('A')).toBe('/')
    const m = getState().model!
    for (const o of ['1.1', '1.2'] as const) expect(m.objectives[o]).toMatchObject({ status: 'demonstrated', verification: { fastTrack: true } })
    expect(m.objectives['1.4'].status).toBe('needs_development')
    expect(recommend(m, getState().content!).objective).toBe('1.4')
  })
  it('B: Easy → Medium after two independent successes, back to Easy after two Medium failures', async () => {
    await boot()
    expect(await launchDemo('B')).toBe('/so/1.4')
    const m = getState().model!
    const kinds = m.decisions.filter((d) => d.objective === '1.4').map((d) => d.kind)
    expect(kinds).toEqual(expect.arrayContaining(['increase_difficulty', 'easier_activities', 'explain_concept', 'interactive_demo']))
    expect(m.objectives['1.4'].recommendedDifficulty).toBe('easy')
    expect(m.remediation).toBeNull()
  })
  it('E: all technical objectives demonstrated; the mixed problem fails on one tagged sub-skill and only that one is revisited', async () => {
    await boot()
    expect(await launchDemo('E')).toBe('/activity/2.7-M1')
    let s = getState()
    for (const o of ['1.1', '1.6', '3.5', '2.2', '2.6']) expect(s.model!.objectives[o as '1.1'].status).toBe('demonstrated')
    expect(s.evaluations['2.7-M1'].diagnosis).toMatchObject({ status: 'identified', subSkill: '2.2.write-through-param', signal: 'test' })
    expect(s.model!.remediation).toBeNull() // first occurrence: a 2.7 mistake for now
    expect(s.drafts['2.7-M1']).toBe(E_SECOND_TRY) // the editor holds a second try with the same mistake
    await submit('2.7-M1', { kind: 'code', code: E_SECOND_TRY })
    s = getState()
    expect(s.model!.remediation).toMatchObject({ stage: 'confirm', subSkill: '2.2.write-through-param', originActivityId: '2.7-M1' })
  })
})

describe('demo scenarios C and D', () => {
  it.each([
    ['C', 'int old = update(score);', '3.1.address-of'],
    ['D', 'update(&score);', '1.4.store-return'],
  ] as const)('scenario %s: replayed history, then the repeated mistake opens the quick check', async (id, line, subSkill) => {
    await boot()
    const route = await launchDemo(id)
    expect(route).toBe('/activity/2.2-E1')
    let s = getState()
    expect(s.student?.demo?.scenario).toBe(id)
    expect(s.model!.objectives['3.1'].status).toBe('applying')
    expect(s.model!.objectives['2.1'].status).toBe('applying')
    // the replayed first mistake was treated as a 2.2 mistake, and the draft holds it for the user
    expect(s.model!.remediation).toBeNull()
    expect(s.model!.decisions.at(-1)!.kind).toBe('continue_practice')
    expect(s.drafts['2.2-E1']).toContain(line)
    const out = await submit('2.2-E1', { kind: 'code', code: s.drafts['2.2-E1'] })
    expect(out.remediationOpened).toBe(true)
    s = getState()
    expect(s.model!.remediation).toMatchObject({ stage: 'confirm', subSkill })
  })
})
