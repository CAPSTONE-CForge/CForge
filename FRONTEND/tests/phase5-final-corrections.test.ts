// Final Phase 5 corrections (PHASE5_REPORT.md §13): the activities released in place of others, the revised activities
// and their rubric criteria, graded with correct, alternative, incorrect, partial and "passes the tests but not the
// requirement" solutions. Each case states what the criterion is meant to detect.
import { describe, expect, it } from 'vitest'
import { ACT, ACTIVITIES } from '../src/content/bank'
import type { Activity } from '../src/content/dsl'
import { HARD_SELECTION, isReleased, SUBSTITUTED } from '../src/content/release'
import { grade } from '../src/engine/grading/evaluate'

const run = (a: Activity, code: string) => grade({ activity: a, submission: { kind: 'code', code }, context: 'practice', submissionNo: 1, id: 't', now: '2026-12-04T00:00:00.000Z' })
const verdict = (id: string, code: string) => {
  const a = ACT[id]
  const ev = run(a, code)
  const unmet = ev.checks.filter((c) => !c.passed).map((c) => a.checks.find((x) => x.id === c.id)!)
  return { passed: ev.passed, testsPassed: ev.tests.every((t) => t.passed), unmet: unmet.map((c) => `${c.level}:${c.rule?.r ?? 'pattern'}`) }
}

describe('released set after the substitutions', () => {
  it('3.7-E1, 1.4-E3 and 2.4-E3 stay authored but unpublished; their replacements are released; 207 in total', () => {
    expect(SUBSTITUTED).toEqual({ '3.7-E1': '3.7-E4', '1.4-E3': '1.4-E5', '2.4-E3': '2.4-E5' })
    for (const [out, inn] of Object.entries(SUBSTITUTED)) {
      expect(ACT[out], out).toBeDefined()
      expect(isReleased(ACT[out]), out).toBe(false)
      expect(isReleased(ACT[inn]), inn).toBe(true)
      expect(ACT[inn].so).toBe(ACT[out].so)
      expect(ACT[inn].diff).toBe('easy')
    }
    const rel = ACTIVITIES.filter(isReleased)
    expect(rel).toHaveLength(207)
    const by = (d: string) => rel.filter((a) => a.diff === d).length
    expect([by('easy'), by('medium'), by('hard')]).toEqual([69, 69, 69])
  })
})

describe('3.7-E4 (released in place of 3.7-E1)', () => {
  it('reference and an index-based alternative pass; the supplementary pointer-arithmetic criterion never blocks', () => {
    expect(verdict('3.7-E4', ACT['3.7-E4'].ref)).toEqual({ passed: true, testsPassed: true, unmet: [] })
    const alt = verdict('3.7-E4', 'int *middle(int *a, int n) {\n    return &a[n / 2];\n}\n')
    expect(alt.passed).toBe(true)
    expect(alt.unmet.every((u) => u.startsWith('supplementary'))).toBe(true)
  })
  it('returning the address of a local copy fails the mandatory criterion (and the write-through test)', () => {
    const v = verdict('3.7-E4', 'int *middle(int *a, int n) {\n    int v = a[n / 2];\n    return &v;\n}\n')
    expect(v.passed).toBe(false)
    expect(v.unmet).toContain('mandatory:no-local-address')
  })
  it('a wrong element (partial) fails the tests', () => {
    expect(verdict('3.7-E4', 'int *middle(int *a, int n) {\n    return a;\n}\n')).toMatchObject({ passed: false, testsPassed: false })
  })
})

describe('1.4-E5 (released in place of 1.4-E3)', () => {
  it('reference and an alternative (two printf calls, renamed parameter) pass', () => {
    expect(verdict('1.4-E5', ACT['1.4-E5'].ref)).toEqual({ passed: true, testsPassed: true, unmet: [] })
    expect(verdict('1.4-E5', 'void showScore(int points) {\n    printf("Score: ");\n    printf("%d\\n", points);\n}\n')).toEqual({ passed: true, testsPassed: true, unmet: [] })
  })
  it('passes the tests but returns a value: the void-result criterion fails, no success', () => {
    const v = verdict('1.4-E5', 'int showScore(int s) {\n    printf("Score: %d\\n", s);\n    return s;\n}\n')
    expect(v).toMatchObject({ passed: false, testsPassed: true })
    expect(v.unmet).toEqual(['mandatory:signature'])
  })
  it('a hard-coded output that ignores the parameter fails the tests and the supplementary criterion', () => {
    const v = verdict('1.4-E5', 'void showScore(int s) {\n    printf("Score: 10\\n");\n}\n')
    expect(v.passed).toBe(false)
    expect(v.unmet).toContain('supplementary:uses-params')
  })
})

describe('2.4-E5 (released in place of 2.4-E3)', () => {
  it('index loop and pointer walk both rely on the terminator and pass', () => {
    expect(verdict('2.4-E5', ACT['2.4-E5'].ref)).toEqual({ passed: true, testsPassed: true, unmet: [] })
    expect(verdict('2.4-E5', "int strLen(char s[]) {\n    char *p = s;\n    while (*p != '\\0') p++;\n    return p - s;\n}\n")).toMatchObject({ passed: true })
  })
  it('calling strlen passes the tests but not the requirement', () => {
    const v = verdict('2.4-E5', 'int strLen(char s[]) {\n    return strlen(s);\n}\n')
    expect(v).toMatchObject({ passed: false, testsPassed: true })
  })
  it('sizeof on the array parameter is wrong and flagged', () => {
    const v = verdict('2.4-E5', 'int strLen(char s[]) {\n    return sizeof(s) - 1;\n}\n')
    expect(v.passed).toBe(false)
  })
})

describe('1.4-E2 (starter is now a void function that prints)', () => {
  it('the starter does not pass; the reference and a renamed alternative do', () => {
    expect(verdict('1.4-E2', ACT['1.4-E2'].starter).passed).toBe(false)
    expect(verdict('1.4-E2', 'int doubleIt(int v) {\n    int r = v * 2;\n    return r;\n}\n')).toEqual({ passed: true, testsPassed: true, unmet: [] })
  })
  it('returning the value while still printing passes the tests but fails "returns, prints nothing"', () => {
    const v = verdict('1.4-E2', 'int doubleIt(int x) {\n    printf("%d\\n", x * 2);\n    return x * 2;\n}\n')
    expect(v.testsPassed).toBe(false) // the extra output changes the program output
    expect(v.unmet).toContain('mandatory:no-output')
  })
})

describe('1.8-E3 (the defect is now a shadowing declaration: 1.5.local-scope)', () => {
  it('the starter fails the no-shadow criterion; the reference and an early-return alternative pass', () => {
    expect(verdict('1.8-E3', ACT['1.8-E3'].starter).unmet).toContain('mandatory:no-shadow')
    expect(verdict('1.8-E3', ACT['1.8-E3'].ref)).toEqual({ passed: true, testsPassed: true, unmet: [] })
    expect(verdict('1.8-E3', 'int pay(int amount) {\n    if (amount >= 1000) return amount - 100;\n    return amount;\n}\n')).toMatchObject({ passed: true, testsPassed: true })
  })
  it('working around the shadow (returning inside the block) passes the tests but keeps the defect: no success', () => {
    const v = verdict('1.8-E3', 'int pay(int amount) {\n    int total = amount;\n    if (amount >= 1000) {\n        int total = amount - 100;\n        return total;\n    }\n    return total;\n}\n')
    expect(v).toMatchObject({ passed: false, testsPassed: true })
    expect(v.unmet).toEqual(['mandatory:no-shadow'])
  })
})

describe('1.8-E2 (tagged 1.3.call-order and 1.2.use-params, not 1.5.local-scope)', () => {
  it('tags', () => {
    expect(ACT['1.8-E2'].skillsUsed).not.toContain('1.5.local-scope')
    expect(ACT['1.8-E2'].skillsUsed).toEqual(expect.arrayContaining(['1.3.call-order', '1.2.use-params']))
  })
  it('moving the return passes; keeping unreachable statements after a correct return passes the tests but not the criterion', () => {
    expect(verdict('1.8-E2', 'int sum3(int a, int b, int c) {\n    return a + b + c;\n}\n')).toMatchObject({ passed: true })
    const v = verdict('1.8-E2', 'int sum3(int a, int b, int c) {\n    int s = a + b + c;\n    return s;\n    s += b;\n}\n')
    expect(v).toMatchObject({ passed: false, testsPassed: true })
    expect(v.unmet).toEqual(['mandatory:no-dead-code'])
  })
  it('a partial fix (adds b but not c) fails the tests', () => {
    expect(verdict('1.8-E2', 'int sum3(int a, int b, int c) {\n    int s = a;\n    s += b;\n    return s;\n}\n')).toMatchObject({ passed: false, testsPassed: false })
  })
})

describe('1.8-H1 (Hard Task 3, an ICV task; tagged 1.3.reuse-helpers, not 1.5.local-scope)', () => {
  it('tags and the Hard Task arrangement are unchanged', () => {
    expect(ACT['1.8-H1'].skillsUsed).toEqual(['1.3.reuse-helpers'])
    expect(ACT['1.8-H1'].diff).toBe('hard')
    expect(isReleased(ACT['1.8-H1'])).toBe(true)
    expect(HARD_SELECTION['1.8']).toEqual({ practice: '1.8-H5', verification: ['1.8-H3', '1.8-H1'] })
  })
  it('fixing the grade but bypassing curve passes the tests and fails the reuse criterion', () => {
    const code = ACT['1.8-H1'].ref.replace('int s = curve(score);', 'int s = score + 5 > 100 ? 100 : score + 5;')
    const v = verdict('1.8-H1', code)
    expect(v).toMatchObject({ passed: false, testsPassed: true })
    expect(v.unmet).toContain('mandatory:calls')
  })
  it('keeping the discarded "score + 5;" statement next to a correct fix fails the useless-expression criterion', () => {
    const code = ACT['1.8-H1'].ref.replace('score = score + 5;', 'score + 5;\n    score = score + 5;')
    const v = verdict('1.8-H1', code)
    expect(v).toMatchObject({ passed: false, testsPassed: true })
    expect(v.unmet).toEqual(['mandatory:no-useless-expr'])
  })
})

describe('3.7-M3 (now also covers the NULL case: 3.5.null-guard)', () => {
  it('reference and a !s guard pass; a version without the guard fails the NULL test', () => {
    expect(verdict('3.7-M3', ACT['3.7-M3'].ref)).toEqual({ passed: true, testsPassed: true, unmet: [] })
    const alt = ACT['3.7-M3'].ref.replace('if (s == NULL) return 0;', 'if (!s) return 0;')
    expect(verdict('3.7-M3', alt)).toEqual({ passed: true, testsPassed: true, unmet: [] })
    const v = verdict('3.7-M3', ACT['3.7-M3'].ref.replace('    if (s == NULL) return 0;\n', ''))
    expect(v).toMatchObject({ passed: false, testsPassed: false })
    expect(v.unmet).toContain('supplementary:null-guard')
  })
})
