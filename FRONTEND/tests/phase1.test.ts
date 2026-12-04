import { describe, expect, it } from 'vitest'
import { applyObjective, correctItemResponse, item, newStudent, submit, submitTwice, wrongItemResponse } from './helpers'
import { ACT } from '../src/content/bank'
import { activityAccess, isUnlocked, lockReason, overall, recommend } from '../src/adaptive'

const C_CODE = (code: string) => ACT['2.2-E1'].starter.replace('// Write the function call and store the previous score in a variable named old\n', `// Write the function call and store the previous score in a variable named old\n    ${code}\n`)

async function unlock22() {
  const st = await newStudent()
  for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']) await applyObjective(st, so)
  return st
}

describe('new student', () => {
  it('starts at 0/23, 0/207, 0% with every competency Not Assessed and correct locks', async () => {
    const st = await newStudent()
    const m = await st.model()
    const o = overall(m, st.content)
    expect(o).toMatchObject({ demonstrated: 0, completed: 0, total: 207, objectives: 23, progress: 0 })
    expect(Object.values(m.objectives).every((r) => r.status === 'not_assessed')).toBe(true)
    expect(st.content.sequence.filter((x) => isUnlocked(m, st.content, x))).toEqual(['1.1'])
    // Appendix B: 2.1 needs SO 1.3 and SO 1.5 (genuine) and the SO 3.1 sequencing gate
    expect(lockReason(m, st.content, '2.1')).toContain('SO 1.3')
    expect(lockReason(m, st.content, '2.1')).toContain('SO 1.5')
    expect(lockReason(m, st.content, '2.1')).toContain('SO 3.1 (sequencing gate)')
    expect(lockReason(m, st.content, '2.1')).not.toContain('SO 1.4')
    expect(recommend(m, st.content).kind).toBe('diagnostic')
  })
})

describe('public content never reveals answers', () => {
  it('omits reference solutions and hidden test code from activity DTOs', async () => {
    const st = await newStudent()
    for (const id of ['1.4-H1', '2.2-M3', '3.3-H2']) {
      const dto = await st.s.content.activity(id)
      const json = JSON.stringify(dto)
      const a = ACT[id]
      for (const t of a.tests.filter((x) => x.hidden)) expect(json).not.toContain(t.main!)
      const body = a.ref.split('\n').filter((l) => l.trim().length > 25 && !a.starter.includes(l)).slice(0, 3)
      for (const l of body) expect(json).not.toContain(l)
    }
  })
  it('a wrong trace prediction returns line marks but no expected output', async () => {
    const st = await newStudent()
    const { evaluation } = await submit(st, '1.1-E1', { kind: 'trace', lines: ['wrong', 'also wrong'] })
    expect(evaluation.passed).toBe(false)
    expect(evaluation.trace?.lines.map((l) => l.status)).toEqual(['wrong', 'wrong'])
    // the program prints "8" and "21"; neither may appear in any answer-bearing field
    const { id: _id, createdAt: _ts, ...rest } = evaluation
    const json = JSON.stringify(rest)
    expect(json).not.toMatch(/\b8\b/)
    expect(json).not.toMatch(/\b21\b/)
    expect(evaluation.tests[0].expectedOutput).toBeUndefined()
    // "wrong" text instead of numbers is not evidence for any specific sub-skill
    expect(evaluation.diagnosis.status).toBe('unidentified')
  })
})

describe('Scenario C — int old = update(score);', () => {
  it('suspects 3.1 “gets an address with &”, confirms it, locks progress, reinforces and resumes', async () => {
    const st = await unlock22()
    const { evaluation } = await submitTwice(st, '2.2-E1', { kind: 'code', code: C_CODE('int old = update(score);') })
    expect(evaluation.passed).toBe(false)
    expect(evaluation.diagnosis.subSkill).toBe('3.1.address-of')
    let m = await st.model()
    const rem = m.remediation!
    expect(rem.stage).toBe('confirm')
    expect(rem.subSkill).toBe('3.1.address-of')
    expect(rem.originCode).toContain('update(score)')
    // original challenge is read-only and everything else is closed until the quick check is done
    expect(activityAccess(m, st.content, '2.2-E1')).toMatchObject({ readOnly: true })
    expect(activityAccess(m, st.content, '1.6-E1').allowed).toBe(false)
    expect(isUnlocked(m, st.content, '2.1')).toBe(false)
    // the quick check cannot be skipped
    await expect(st.s.evaluation.evaluateItem({ itemId: rem.quickCheck.items[0], response: { kind: 'skip' }, remediationId: rem.id })).rejects.toThrow(/cannot be skipped/)
    // fail the quick check → weakness confirmed
    await st.s.evaluation.evaluateItem({ itemId: rem.quickCheck.items[0], response: wrongItemResponse(item(rem.quickCheck.items[0])), remediationId: rem.id })
    m = await st.model()
    expect(m.remediation!.stage).toBe('reinforce')
    expect(m.objectives['3.1'].status).toBe('needs_reinforcement')
    // only reinforcement activities are open; dependents of 3.1 stay locked
    expect(isUnlocked(m, st.content, '2.2')).toBe(false)
    expect(activityAccess(m, st.content, '1.6-E1').allowed).toBe(false)
    // two independent reinforcement successes
    for (let i = 0; i < 2; i++) {
      const next = recommend(await st.model(), st.content)
      expect(next.kind).toBe('reinforce')
      await submit(st, next.activityId!)
    }
    m = await st.model()
    expect(m.remediation!.stage).toBe('resume')
    expect(activityAccess(m, st.content, '2.2-E1')).toMatchObject({ allowed: true, readOnly: false, context: 'resume' })
    // FR-CPR-05: the unseen check is passed, but 3.1 needs reinforcement until the interrupted challenge is resumed
    expect(m.objectives['3.1'].status).toBe('needs_reinforcement')
    // resume and pass without help → integrated competency confirmed, and 3.1 returns (FR-RM-11)
    await submit(st, '2.2-E1')
    m = await st.model()
    expect(m.remediation).toBeNull()
    expect(m.remediations.at(-1)!.stage).toBe('done')
    expect(m.decisions.some((d) => d.kind === 'integration_confirmed')).toBe(true)
    expect(m.objectives['3.1'].status).toBe('applying')
    expect(m.objectives['3.1'].reinforcementHistory.at(-1)).toMatchObject({ endedAt: expect.any(String), outcome: expect.stringMatching(/solved without help/) })
  })

  it('confirmed-slip branch: passing the quick check keeps the student on the challenge with a Level 1 hint', async () => {
    const st = await unlock22()
    await submitTwice(st, '2.2-E1', { kind: 'code', code: C_CODE('int old = update(score);') })
    let m = await st.model()
    const rem = m.remediation!
    for (const id of rem.quickCheck.items) await st.s.evaluation.evaluateItem({ itemId: id, response: correctItemResponse(item(id)), remediationId: rem.id })
    m = await st.model()
    expect(m.remediation).toBeNull()
    expect(m.remediations.at(-1)!.stage).toBe('slip')
    expect(m.pendingAssist['2.2-E1'].hintMax).toBe(1)
    expect(activityAccess(m, st.content, '2.2-E1')).toMatchObject({ allowed: true, readOnly: false })
    // a pass now is guided, not independent
    await submit(st, '2.2-E1')
    m = await st.model()
    expect(m.attempts.at(-1)!.guided).toBe(true)
  })
})

describe('Scenario D — update(&score);', () => {
  it('traces the ignored return value to 1.4 “stores or uses a returned value”', async () => {
    const st = await unlock22()
    const { evaluation } = await submitTwice(st, '2.2-E1', { kind: 'code', code: C_CODE('update(&score);') })
    expect(evaluation.diagnosis.subSkill).toBe('1.4.store-return')
    const m = await st.model()
    expect(m.remediation?.subSkill).toBe('1.4.store-return')
    expect(m.remediation?.objective).toBe('1.4')
  })
})
