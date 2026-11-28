// Demo scenarios are built by replaying real submissions through the store, grader and engine.
import { describe, expect, it } from 'vitest'
import { boot, getState, submit } from '../src/state/store'
import { launchDemo } from '../src/demo/scenarios'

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
