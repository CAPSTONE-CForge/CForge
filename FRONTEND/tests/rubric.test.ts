// Rubric criteria of the released activities (content/rubric.ts; SRS FR-ACT-01; CAR).
import { describe, expect, it } from 'vitest'
import { ACTIVITIES } from '../src/content/bank'
import { isMandatory, type Activity } from '../src/content/dsl'
import { isReleased } from '../src/content/release'
import { RUBRIC_NOTES, WITHOUT_CRITERIA } from '../src/content/rubric'
import { analyse, decide } from '../src/engine/grading/criteria'
import { grade } from '../src/engine/grading/evaluate'
import type { Submission } from '../src/services/api/types'
import { correctSubmission } from './support/replay'
import { renameLocals } from '../scripts/variants'

const RELEASED = ACTIVITIES.filter((a) => isReleased(a) && !a.challenge)
const run = (a: Activity, submission: Submission) => grade({ activity: a, submission, context: 'practice', submissionNo: 1, id: 't', now: '2026-12-03T00:00:00.000Z' })
const code = (a: Activity, src: string) => run(a, { kind: 'code', code: src })

describe('rubric coverage of the released activities', () => {
  it('every released activity has applicable criteria, except the documented ones', () => {
    expect(RELEASED).toHaveLength(207)
    const none = RELEASED.filter((a) => a.checks.length === 0).map((a) => a.id)
    expect(none).toEqual(Object.keys(WITHOUT_CRITERIA))
    for (const why of Object.values(WITHOUT_CRITERIA)) expect(why.length).toBeGreaterThan(40)
  })

  it('criteria are well formed: unique ids, a description, a level, one decision mechanism, known functions', () => {
    for (const a of RELEASED) {
      const ids = a.checks.map((c) => c.id)
      expect(new Set(ids).size, a.id).toBe(ids.length)
      const keys = a.checks.map((c) => JSON.stringify(c.rule ?? c.response ?? c.special ?? c.re))
      expect(new Set(keys).size, `${a.id}: duplicate criteria`).toBe(keys.length)
      const ref = analyse(a.ref)!
      for (const c of a.checks) {
        expect(c.msg.trim().length, c.id).toBeGreaterThan(10)
        expect(['mandatory', 'supplementary'], c.id).toContain(c.level)
        const mechanisms = [c.rule, c.response, c.special, c.re || undefined].filter(Boolean)
        expect(mechanisms, `${c.id}: one mechanism`).toHaveLength(1)
        if (c.rule) for (const n of ['fn', 'caller', 'callee'] as const) { const v = (c.rule as Record<string, unknown>)[n]; if (typeof v === 'string') expect(ref.prog.funcs.has(v) || v === 'main', `${c.id} names ${v}`).toBe(true) }
        if (c.re) expect(() => new RegExp(c.re, c.flags), c.id).not.toThrow()
      }
      // no source-code criterion on an activity in which no code is written
      if (a.kind === 'trace' || a.kind === 'memory' || a.kind === 'build') for (const c of a.checks) expect(c.response, c.id).toBeDefined()
    }
  })

  it('the reference solution satisfies every criterion of its activity', () => {
    const bad: string[] = []
    for (const a of RELEASED) {
      const ev = run(a, correctSubmission(a))
      if (!ev.passed) bad.push(`${a.id}: not passed`)
      for (const c of ev.checks) if (!c.passed) bad.push(c.id)
    }
    expect(bad).toEqual([])
  })

  it('an alternative correct solution (every local and parameter renamed) satisfies the same criteria', () => {
    const bad: string[] = []
    let renamed = 0
    for (const a of RELEASED.filter((x) => x.kind === 'code' || x.kind === 'fix')) {
      const alt = renameLocals(a)
      if (alt !== a.ref) renamed++
      const ev = code(a, alt)
      if (!ev.passed) bad.push(`${a.id}: not passed`)
      for (const c of ev.checks) if (!c.passed) bad.push(c.id)
    }
    expect(bad).toEqual([])
    expect(renamed).toBeGreaterThan(150)
  })

  it('the starter code is never a successful submission', () => {
    const passed = RELEASED.filter((a) => a.kind === 'code' || a.kind === 'fix').filter((a) => code(a, a.starter).passed).map((a) => a.id)
    expect(passed).toEqual([])
  })

  it('a fix task whose criterion names the defect: the starter fails that criterion, the reference meets it', () => {
    const defect: Record<string, string> = { '1.8-E2': 'no-dead-code', '1.8-E3': 'no-shadow', '1.8-M1': 'loop-progress', '1.8-H1': 'no-useless-expr', '1.8-H3': 'no-shadow', '1.5-M2': 'no-shadow' }
    for (const [id, r] of Object.entries(defect)) {
      const a = RELEASED.find((x) => x.id === id)!
      const c = a.checks.find((x) => x.rule?.r === r)!
      expect(c, id).toBeDefined()
      expect(isMandatory(c), id).toBe(true)
      expect(decide(c.rule!, analyse(a.starter, a.ref)!), `${id} starter`).toBe(false)
      expect(decide(c.rule!, analyse(a.ref, a.ref)!), `${id} reference`).toBe(true)
    }
  })

  it('passing every test without the required construct is not a success, and CAR evidence shows it', () => {
    // 1.3-E3: perimeter must call add; 2 * (w + h) passes the tests
    const a = RELEASED.find((x) => x.id === '1.3-E3')!
    const ev = code(a, a.ref.replace(/return add\([^;]*;/, 'return 2 * (w + h);'))
    expect(ev.tests.every((t) => t.passed)).toBe(true)
    expect(ev.passed).toBe(false)
    expect(ev.checks.filter((c) => !c.passed).length).toBeGreaterThan(0)
  })

  it('supplementary criteria count in the evaluation but never block completion', () => {
    // 1.2-M2: a correct max3 that prints as well returns the right value; the "returns, prints nothing" quality is supplementary
    const a = RELEASED.find((x) => x.id === '1.2-M2')!
    const c = a.checks.find((x) => x.rule?.r === 'no-output')!
    expect(c.level).toBe('supplementary')
    const ev = code(a, 'int max3(int a, int b, int c) {\n    int m = a;\n    if (b > m) m = b;\n    if (c > m) m = c;\n    printf("");\n    return m;\n}\n')
    expect(ev.passed).toBe(true)
    expect(ev.checks.find((x) => x.id === c.id)!.passed).toBe(false)
  })

  it('a partial solution satisfies some criteria and not others (criterion-level evidence)', () => {
    // 3.3-H1: allocates with sizeof but never frees
    const a = RELEASED.find((x) => x.id === '3.3-H1')!
    const ev = code(a, a.ref.replace(/\n\s*free\([^)]*\);/, ''))
    const by = Object.fromEntries(ev.checks.map((c) => [a.checks.find((x) => x.id === c.id)!.rule?.r ?? 'other', c.passed]))
    expect(by['alloc-sizeof']).toBe(true)
    expect(by['free-all']).toBe(false)
    expect(ev.passed).toBe(false)
  })

  it('trace, memory and build activities: one response criterion per expected element', () => {
    for (const a of RELEASED.filter((x) => x.kind === 'memory')) expect(a.checks).toHaveLength(a.memory!.cells.length)
    const t = RELEASED.find((x) => x.kind === 'trace')!
    const right = correctSubmission(t) as { kind: 'trace'; lines: string[] }
    const wrong = { ...right, lines: right.lines.map((l, i) => (i === 0 ? l + 'x' : l)) }
    const ev = run(t, wrong)
    expect(ev.checks.filter((c) => !c.passed).length).toBe(1)
    expect(ev.checks.length).toBe(right.lines.length)
  })

  it('every dropped template rule is recorded with a reason', () => {
    for (const n of RUBRIC_NOTES) for (const d of n.dropped) expect(d.why.length, `${n.activity} ${d.rule}`).toBeGreaterThan(10)
  })
})
