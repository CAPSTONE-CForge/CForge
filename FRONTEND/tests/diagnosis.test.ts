// Sub-skill diagnosis from all five signals (§8), using the real grader on deliberately wrong submissions.
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/content/bank'
import { grade } from '../src/engine/grading/evaluate'
import { diagnose } from '../src/engine/grading/diagnose'
import type { Submission } from '../src/services/api/types'

const ev = (id: string, code: string) => grade({ activity: ACT[id], submission: { kind: 'code', code } as Submission, context: 'practice', submissionNo: 1, id: 't', now: '' })
const fn = (id: string, body: string) => ACT[id].starter.replace(/\/\/ TODO[^\n]*\n/, body + '\n')

describe('signal 1 — compiler and runtime diagnostics', () => {
  it('an int passed to an int * parameter → 3.1 “gets an address with &”', () => {
    const code = ACT['2.2-E1'].starter.replace('// Write the function call and store the previous score in a variable named old\n', '// Write the function call and store the previous score in a variable named old\n    int old = update(score);\n')
    expect(ev('2.2-E1', code).diagnosis).toMatchObject({ status: 'identified', subSkill: '3.1.address-of', signal: 'compiler' })
  })
  it('a missing base case (stack overflow) → 1.6 “has a reachable base case”', () => {
    const d = ev('1.6-E4', fn('1.6-E4', '    return b * power(b, exp - 1);')).diagnosis
    expect(d).toMatchObject({ subSkill: '1.6.base-case', signal: 'runtime' })
  })
  it('an out-of-scope variable → 1.5 “uses a variable only where it is visible”', () => {
    const code = ACT['1.5-E3'].starter
    expect(ev('1.5-E3', code).diagnosis.subSkill).toBe('1.5.local-scope')
  })
})

describe('signal 3 — concept checks', () => {
  it('perimeter without the add helper → 1.3 “calls the given helper functions”', () => {
    const d = ev('1.3-E3', fn('1.3-E3', '    return 2 * (w + h);')).diagnosis
    expect(d).toMatchObject({ subSkill: '1.3.reuse-helpers', signal: 'check' })
  })
})

describe('signal 4 — execution-trace divergence (code runs but behaves wrongly)', () => {
  it('swap changes local copies instead of *a and *b → 2.2 “writes *param, not param”', () => {
    const d = ev('2.2-M1', fn('2.2-M1', '    int t = *a;\n    int u = *b;\n    t = u;\n    u = t;')).diagnosis
    expect(d).toMatchObject({ status: 'identified', subSkill: '2.2.write-through-param', signal: 'trace_divergence' })
    expect(d.reason).toContain('local')
  })
  it('grow changes a struct copy → 2.5 “uses a struct pointer to change the caller’s struct”', () => {
    const d = ev('2.5-E4', fn('2.5-E4', '    Rect c = *r;\n    c.w += d;\n    c.h += d;')).diagnosis
    // 2.5-E4 has a concept check (“use ->”), which is signal 3 and comes before divergence (signal 4)
    expect(d.subSkill).toBe('2.5.struct-pointer')
    expect(['check', 'trace_divergence']).toContain(d.signal)
  })
  it('the same struct-copy mistake on an activity without a check is found by divergence', () => {
    const a = { ...ACT['2.5-E4'], checks: [] }
    const d = grade({ activity: a, submission: { kind: 'code', code: fn('2.5-E4', '    Rect c = *r;\n    c.w += d;\n    c.h += d;') }, context: 'practice', submissionNo: 1, id: 't', now: '' }).diagnosis
    expect(d).toMatchObject({ subSkill: '2.5.struct-pointer', signal: 'trace_divergence' })
  })
  it('a function that prints instead of returning → 1.4 “returns a result instead of printing it”', () => {
    const code = ACT['1.4-E2'].starter.replace(/int doubleIt\(int x\) \{[\s\S]*?\n\}/, 'int doubleIt(int x) {\n    printf("%d\\n", x * 2);\n    return 0;\n}')
    const d = ev('1.4-E2', code).diagnosis
    expect(d.subSkill).toBe('1.4.return-not-print')
  })
  it('a callback that is never called → 2.6 “declares and calls a function-pointer parameter”', () => {
    const d = ev('2.6-E5', fn('2.6-E5', '    for (int i = 0; i < n; i++) { }')).diagnosis
    expect(d).toMatchObject({ subSkill: '2.6.call-callback', signal: 'trace_divergence' })
  })
  it('a recursive call that does not move correctly → 1.6 “makes each recursive call move toward the base case”', () => {
    const d = ev('1.6-E4', fn('1.6-E4', '    if (exp == 0) return 1;\n    return b * power(b - 1, exp - 1);')).diagnosis
    expect(d).toMatchObject({ subSkill: '1.6.smaller-call', signal: 'trace_divergence' })
  })
  it('hidden-test divergence never names anything from the hidden test or an expected value', () => {
    const d = ev('2.2-M1', fn('2.2-M1', '    int t = *a;\n    t = *b;')).diagnosis
    expect(d.reason).not.toMatch(/\b8\b|\b3\b/)
  })
})

describe('signal 2 — failed tests point at their sub-skill tags', () => {
  it('a failed test whose sub-skill no passing test shares names that sub-skill', () => {
    const d = diagnose({ objective: '2.7', diagnostics: [], checks: [], tests: [
      { id: 't1', name: 'Test 1', passed: true, skills: ['1.4.return-not-print'] },
      { id: 't2', name: 'Test 2', passed: false, skills: ['2.2.write-through-param'] },
    ] })
    expect(d).toMatchObject({ status: 'identified', subSkill: '2.2.write-through-param', signal: 'test', evidence: { testId: 't2' } })
  })
  it('the activity’s single tag on every failed test is evidence for that sub-skill', () => {
    expect(ev('1.2-E2', ACT['1.2-E2'].ref.replace('width * height', 'width + height')).diagnosis).toMatchObject({ subSkill: '1.2.use-params', signal: 'test' })
  })
})

describe('honest fallback', () => {
  it('ambiguous evidence is not turned into an invented diagnosis', () => {
    const d = diagnose({ objective: '2.7', diagnostics: [], checks: [], divergence: null, tests: [
      { id: 't1', name: 'Test 1', passed: false, skills: ['1.4.return-not-print'] },
      { id: 't2', name: 'Test 2', passed: false, skills: ['2.2.write-through-param'] },
    ] })
    expect(d.status).toBe('unidentified')
    expect(d.subSkill).toBeNull()
    expect(d.reason).toMatch(/could not identify a specific sub-skill/)
    expect(d.candidates).toEqual(['1.4.return-not-print', '2.2.write-through-param'])
  })
})

describe('signal 5 — signature mismatch (errors inside the tests’ main)', () => {
  it('a value parameter where the tests pass an address → copy/strategy sub-skill', () => {
    const d = ev('2.2-M1', 'void swap(int a, int b) {\n    int t = a;\n    a = b;\n    b = t;\n}')
    expect(d.diagnosis).toMatchObject({ signal: 'signature', subSkill: '2.1.copy-semantics' })
    expect(d.diagnostics[0].location).toBe('harness')
  })
})
