// Phase 6 diagnostic corrections (PHASE6_BUG_FIXES.md B6-01 … B6-07, found by the mutation probe, B6-11, found in the
// catalogue review, B6-14, the owner's all-tests-failed decision, and B6-15, the partial sub-skills), each pinned here
// with the real grader / interpreter.
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/content/bank'
import { runC } from '../src/engine/c/interpreter'
import { designGaps } from '../src/engine/grading/criteria'
import { diagnose, type DiagnoseInput } from '../src/engine/grading/diagnose'
import { grade } from '../src/engine/grading/evaluate'
import { newStudent, submit } from './helpers'
import { seedScenario } from './support/scenarios'

const ev = (id: string, code: string) => grade({ activity: ACT[id], submission: { kind: 'code', code }, context: 'practice', submissionNo: 1, id: 't', now: '' })
const H = '#include <stdio.h>\n#include <stdlib.h>\n'

describe('B6-01 a compile failure is not evidence of a concept weakness', () => {
  it('a missing semicolon in an otherwise correct solution is reported, not diagnosed as a sub-skill', () => {
    const code = ACT['1.1-M1'].ref.replace('return 40;', 'return 40')
    expect(code).not.toBe(ACT['1.1-M1'].ref)
    const e = ev('1.1-M1', code)
    expect(e.passed).toBe(false)
    expect(e.compiled).toBe(false)
    expect(e.diagnostics.map((d) => d.code)).toContain('E_SYNTAX')
    expect(e.diagnosis.status).toBe('unidentified')
    expect(e.diagnosis.subSkill).toBeNull()
  })
  it('unevaluated checks still count as unmet (completion and CAR are unchanged), but feed no sub-skill tally', () => {
    const e = ev('1.4-E5', 'void showScore(int s) {\n    printf("Score: %d\\n", s)\n}\n')
    expect(e.compiled).toBe(false)
    expect(e.checks.some((c) => !c.passed)).toBe(true)
    expect(e.bySubSkill.every((b) => b.failed === 0 || ACT['1.4-E5'].tests.some((t) => t.skills.includes(b.subSkill)))).toBe(true)
    expect(e.diagnosis.subSkill).toBeNull()
  })
})

describe('B6-02 cause before consequence', () => {
  it('an uninitialized loop index that then runs out of bounds names 1.5.init-before-use, bounds kept as a candidate', () => {
    const code = ACT['1.4-H1'].ref.replace('for (int i = 0;', 'for (int i;')
    expect(code).not.toBe(ACT['1.4-H1'].ref)
    const e = ev('1.4-H1', code)
    expect(e.diagnosis).toMatchObject({ status: 'identified', subSkill: '1.5.init-before-use', errorPattern: 'M_UNINIT_VAR' })
  })
  it('without an earlier uninitialized read, the runtime error itself is still named', () => {
    const d = diagnose({ objective: '3.2', diagnostics: [{ code: 'E_OUT_OF_BOUNDS', message: 'index 5 is outside', severity: 'runtime', location: 'student', line: 3 }], tests: [], checks: [] })
    expect(d.status).toBe('identified')
    expect(d.subSkill).not.toBe('1.5.init-before-use')
  })
})

describe('B6-03 printf format slips are not value-vs-address confusion', () => {
  it('a double printed with %d is E_PRINTF_FORMAT and is not mapped to a sub-skill', () => {
    const r = runC(`${H}int main(void) { double avg = 2.5; printf("%d\\n", avg); return 0; }`)
    expect(r.compileErrors[0]?.code ?? r.runtimeError?.code).toBe('E_PRINTF_FORMAT')
  })
  it('a pointer printed with %d is still E_PRINTF_TYPE (the & / * confusion it is evidence of)', () => {
    const r = runC(`${H}int main(void) { int x = 1; int *p = &x; printf("%d\\n", p); return 0; }`)
    expect(r.compileErrors[0]?.code ?? r.runtimeError?.code).toBe('E_PRINTF_TYPE')
  })
})

describe('B6-04 an all-tests-failed test-tag diagnosis does not claim other checks passed', () => {
  it('when every test fails and something agrees, the tag is named without claiming that other checks passed', () => {
    const d = diagnose({ objective: '1.2', diagnostics: [], checks: [], divergence: { subSkill: '1.2.use-params', detail: 'The result ignores a parameter.' }, tests: [
      { id: 'T1', name: 'Test 1', passed: false, skills: ['1.2.use-params'] },
      { id: 'T2', name: 'Test 2', passed: false, skills: ['1.2.use-params'] },
    ] })
    expect(d).toMatchObject({ status: 'identified', subSkill: '1.2.use-params', signal: 'test' })
    expect(d.reason).not.toMatch(/while the other checks/)
  })
  it('still contrasts with the passing tests when some passed', () => {
    const d = diagnose({ objective: '1.2', diagnostics: [], checks: [], tests: [
      { id: 'T1', name: 'Test 1', passed: true, skills: ['1.2.params'] },
      { id: 'T2', name: 'Test 2', passed: false, skills: ['1.2.use-params'] },
    ] as never })
    expect(d.reason).toMatch(/while the other checks of your code did/)
  })
})

describe('B6-05 malloc for one-byte elements needs no sizeof', () => {
  const warns = (src: string) => runC(src).warnings.map((w) => w.code)
  it('char buffers: no W_MALLOC_NO_SIZEOF (sizeof(char) is 1 by definition)', () => {
    expect(warns(`${H}int main(void) { int n = 4; char *s = malloc(n + 1); s[0] = 0; free(s); return 0; }`)).not.toContain('W_MALLOC_NO_SIZEOF')
    expect(warns(`${H}int main(void) { int n = 4; char *s; s = malloc(n + 1); s[0] = 0; free(s); return 0; }`)).not.toContain('W_MALLOC_NO_SIZEOF')
  })
  it('int buffers sized in elements still warn', () => {
    expect(warns(`${H}int main(void) { int n = 4; int *a = malloc(n); free(a); return 0; }`)).toContain('W_MALLOC_NO_SIZEOF')
  })
  it('a char allocation inside a called function does not inherit the caller’s target type', () => {
    expect(warns(`${H}int *mk(int n) { int *a = malloc(n); return a; }\nint main(void) { char *s = (char *)mk(4); free(s); return 0; }`)).toContain('W_MALLOC_NO_SIZEOF')
  })
})

describe('B6-06 1.4-E5: a value-returning function where the task requires none is diagnosed as 1.4.void-result', () => {
  it('int return that still prints the right text: fails the signature criterion, names void-result', () => {
    const e = ev('1.4-E5', 'int showScore(int s) {\n    printf("Score: %d\\n", s);\n    return s;\n}\n')
    expect(e.passed).toBe(false)
    expect(e.diagnosis).toMatchObject({ status: 'identified', subSkill: '1.4.void-result', signal: 'check', errorPattern: 'M_RET_VOID' })
  })
  it('a void function with the wrong text meets the void criterion (any naming comes only from the all-tests-failed tag rule)', () => {
    const e = ev('1.4-E5', 'void showScore(int s) {\n    printf("Score %d\\n", s);\n}\n')
    expect(e.checks.find((c) => /signature/i.test(c.id + c.description))?.passed ?? true).toBe(true)
    // Known limitation, kept for instructor/researcher review (PHASE6_DIAGNOSTIC_COVERAGE.md §L1): every test of 1.4-E5 is
    // tagged 1.4.void-result, so when all of them fail the established test-tag rule names it.
    expect(e.diagnosis.signal).not.toBe('check')
    expect(e.diagnosis.reason).not.toMatch(/while the other checks/)
  })
  it('the reference passes', () => {
    expect(ev('1.4-E5', ACT['1.4-E5'].ref).passed).toBe(true)
  })
})

describe('B6-07 using the result of a void function inside the tests is a void-result signature finding', () => {
  it('the 1.4-E2 void starter is diagnosed as 1.4.void-result', () => {
    const e = ev('1.4-E2', ACT['1.4-E2'].starter)
    expect(e.diagnosis).toMatchObject({ status: 'identified', subSkill: '1.4.void-result', errorPattern: 'M_RET_VOID' })
  })
  it('an int function that prints instead of returning stays 1.4.return-not-print', () => {
    const e = ev('1.4-E2', 'int doubleIt(int x) {\n    printf("%d\\n", x * 2);\n    return 0;\n}\n')
    expect(e.diagnosis.subSkill).toBe('1.4.return-not-print')
  })
})

describe('B6-11 a criterion left untagged in review stays untagged in the evaluation result', () => {
  const discard = (code: string) => code.replace(/(\n(\s*)return )/, '\n$2(void)0;\n$21 + 1;$1')
  it('1.8-H1: the failed untagged criterion carries no sub-skill, blocks completion, and names no sub-skill', () => {
    const code = discard(ACT['1.8-H1'].ref)
    expect(code).not.toBe(ACT['1.8-H1'].ref)
    const e = ev('1.8-H1', code)
    const failed = e.checks.filter((c) => !c.passed)
    expect(failed.map((c) => c.description)).toEqual(['curve keeps every value it computes (no calculation whose result is thrown away).'])
    expect(failed[0].skills).toEqual([])
    expect(e.passed).toBe(false)
    expect(e.diagnosis.status).toBe('unidentified')
  })
  it('a diagnostic criterion without its own tag still reports the sub-skill of its pattern', () => {
    const e = ev('1.4-E5', 'int showScore(int s) {\n    printf("Score: %d\n", s);\n    return s;\n}\n')
    const failed = e.checks.filter((c) => !c.passed)
    expect(failed.length).toBeGreaterThan(0)
    expect(failed.every((c) => c.skills.length > 0)).toBe(true)
  })
})

describe('B6-14 every test failed: a test tag alone is not enough evidence (owner decision, replaces L1)', () => {
  const allFail: DiagnoseInput['tests'] = [
    { id: 'T1', name: 'Test 1', passed: false, skills: ['1.2.use-params'] },
    { id: 'T2', name: 'Test 2', passed: false, skills: ['1.2.use-params'] },
  ]
  it('no agreeing evidence: unidentified, the tag stays a candidate', () => {
    const d = diagnose({ objective: '1.2', diagnostics: [], checks: [], divergence: null, tests: [...allFail] })
    expect(d).toMatchObject({ status: 'unidentified', subSkill: null })
    expect(d.candidates).toEqual(['1.2.use-params'])
  })
  it('a failed diagnostic criterion of the same sub-skill agrees: named', () => {
    const d = diagnose({ objective: '1.2', diagnostics: [], divergence: null, tests: [...allFail], checks: [{ id: 'C1', description: 'uses its parameters', passed: false, skills: ['1.2.use-params'] }] })
    expect(d).toMatchObject({ status: 'identified', subSkill: '1.2.use-params', signal: 'test' })
  })
  it('divergence pointing elsewhere does not rescue the tag; the divergence is reported instead', () => {
    const d = diagnose({ objective: '1.2', diagnostics: [], checks: [], divergence: { subSkill: '1.4.return-not-print', detail: 'The function prints instead of returning.' }, tests: [...allFail] })
    expect(d).toMatchObject({ status: 'identified', subSkill: '1.4.return-not-print', signal: 'trace_divergence' })
  })
  it('a slip in the output text of 1.4-E5 (every test fails) is no longer called a void-result weakness', () => {
    const code = ACT['1.4-E5'].ref.replace('Score: ', 'Score ')
    expect(code).not.toBe(ACT['1.4-E5'].ref)
    const e = ev('1.4-E5', code)
    expect(e.passed).toBe(false)
    expect(e.diagnosis.subSkill).not.toBe('1.4.void-result')
  })
  it('some tests pass: the failed tag is named as before (no corroboration needed)', () => {
    const d = diagnose({ objective: '2.7', diagnostics: [], checks: [], tests: [
      { id: 't1', name: 'Test 1', passed: true, skills: ['1.4.return-not-print'] },
      { id: 't2', name: 'Test 2', passed: false, skills: ['2.2.write-through-param'] },
    ] })
    expect(d).toMatchObject({ status: 'identified', subSkill: '2.2.write-through-param', signal: 'test' })
  })
  it('a wrong operator in 1.2-E2 (every test fails) is not named 1.2.use-params through the tests', () => {
    const e = ev('1.2-E2', ACT['1.2-E2'].ref.replace('width * height', 'width + height'))
    // a wrong operator is not "does not use its parameters": nothing agrees with the tag (scenario E, where the trace
    // agrees, still opens reinforcement: tests/scenarios.test.ts)
    expect(e.diagnosis.signal === 'test' && e.diagnosis.subSkill === '1.2.use-params').toBe(false)
  })
})

describe('B6-15 design gaps against the reference name 1.5.lifetime and 1.2.use-params (§3 partial sub-skills)', () => {
  it('a static counter made an ordinary local is named 1.5.lifetime through the trace', () => {
    for (const id of ['1.5-H1', '1.5-H3', '1.5-H5', '1.8-M3']) {
      const code = ACT[id].ref.replace(/\bstatic (int|long|double)\b/, '$1')
      expect(code).not.toBe(ACT[id].ref)
      const e = ev(id, code)
      expect(e.passed).toBe(false)
      expect(e.diagnosis, id).toMatchObject({ status: 'identified', subSkill: '1.5.lifetime', signal: 'trace_divergence' })
      expect(e.diagnosis.reason).toMatch(/ordinary local variable/)
    }
  })
  it('B6-16: 1.5-M1, whose static-local criterion now carries 1.5.lifetime, names lifetime through that criterion', () => {
    expect(ACT['1.5-M1'].checks.find((c) => c.rule?.r === 'static-local')?.skills).toEqual(['1.5.lifetime'])
    const e = ev('1.5-M1', ACT['1.5-M1'].ref.replace('static int', 'int'))
    expect(e.diagnosis).toMatchObject({ status: 'identified', subSkill: '1.5.lifetime', signal: 'check' })
    // the criterion's level and the completion rule are unchanged
    expect(e.checks.find((c) => c.id === '1.5-M1-C1')).toMatchObject({ passed: false, level: 'mandatory' })
  })
  it('a function that never uses one of its parameters is named 1.2.use-params', () => {
    const e = ev('1.2-M1', ACT['1.2-M1'].ref.replace('price * percent / 100.0', 'price * 10 / 100.0'))
    expect(e.passed).toBe(false)
    expect(e.diagnosis).toMatchObject({ status: 'identified', subSkill: '1.2.use-params' })
    expect(e.diagnosis.reason).toMatch(/never uses its parameter percent/)
  })
  it('the comparison is structural: renamed parameters and locals that are used, or a kept static, are no gap', () => {
    const ref = ACT['1.5-H3'].ref
    expect(designGaps(ref, ref, 'deposit')).toEqual({})
    expect(designGaps(ref.replace(/amount/g, 'cash').replace(/balance/g, 'total'), ref, 'deposit')).toEqual({})
    // a differently named ordinary local is not claimed to be the reference's static (no guess about intent)
    expect(designGaps('int deposit(int amount) {\n    int total = 0;\n    total += amount;\n    return total;\n}\n', ref, 'deposit')).toEqual({})
    // a different parameter count is a signature question, not this one
    expect(designGaps('double discounted(double price) {\n    return price;\n}\n', ACT['1.2-M1'].ref, 'discounted')).toEqual({})
    expect(designGaps('double discounted(double price, int percent) {\n    return price;\n}\n', ACT['1.2-M1'].ref, 'discounted')).toEqual({ unreadParam: 'percent' })
  })
  it('a parameter that is used, only wrongly, is not named 1.2.use-params', () => {
    const e = ev('1.2-E2', ACT['1.2-E2'].ref.replace('width * height', 'width + height'))
    expect(e.passed).toBe(false)
    expect(e.diagnosis.subSkill).not.toBe('1.2.use-params')
  })
  it('an earlier rule that recognises the step still decides (print instead of return, with a parameter unused)', () => {
    const e = ev('2.7-E1', 'int largest(int a, int b) {\n    printf("%d\\n", b);\n    return 0;\n}\n')
    expect(e.diagnosis.subSkill).toBe('1.4.return-not-print')
  })
  it('a sub-skill not allowed in the activity is never named by the comparison', () => {
    // 1.2-M1 comes before SO 1.4 and SO 1.5: printing instead of returning there names neither 1.4 nor a design gap
    const e = ev('1.2-M1', 'double discounted(double price, int percent) {\n    printf("%f\\n", price - price * percent / 100.0);\n    return 0;\n}\n')
    expect(e.passed).toBe(false)
    expect(e.diagnosis.subSkill).toBeNull()
  })
  it('the correct solution is never diagnosed', () => {
    for (const id of ['1.5-H1', '1.5-H3', '1.2-M1']) expect(ev(id, ACT[id].ref)).toMatchObject({ passed: true, diagnosis: { status: 'none' } })
  })
  it('reinforcement: the same parameter-ignoring mistake twice in a 2.7 activity opens a 1.2.use-params cycle', async () => {
    const st = await newStudent()
    await seedScenario(st, 'E')
    const wrong = { kind: 'code' as const, code: 'int largest(int a, int b) {\n    return b;\n}\n' }
    await submit(st, '2.7-E1', wrong)
    const me = (await st.s.auth.current())!
    expect(st.s.db.evaluations(me.id).at(-1)!.diagnosis).toMatchObject({ status: 'identified', subSkill: '1.2.use-params' })
    // a second, different attempt with the same mistake (an identical resubmission is not a recurrence)
    await submit(st, '2.7-E1', { kind: 'code', code: 'int largest(int a, int b) {\n    int bigger = b;\n    return bigger;\n}\n' })
    const m = await st.model()
    expect(m.remediation).toMatchObject({ stage: 'confirm', subSkill: '1.2.use-params', originActivityId: '2.7-E1' })
  })
})
