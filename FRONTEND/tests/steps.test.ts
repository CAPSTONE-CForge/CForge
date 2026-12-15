// "What to do" steps (src/content/steps.ts): every id exists, every Functions activity has steps, and no step gives
// away code: no code characters, no declaration, no line or code name from the reference solution, no hint text.
import { describe, expect, it } from 'vitest'
import { ACT, ACTIVITIES } from '../src/content/bank'
import { activityHints } from '../src/content/catalog'
import { isReleased } from '../src/content/release'
import { RESERVED_IDS } from '../src/content/verificationPool'
import { PARAM_TRACE_STEPS, POINTER_TRACE_STEPS, STEPS, TRACE_STEPS, stepsFor } from '../src/content/steps'

const CODE_CHARS = /[(){};[\]*&=<>]/
const DECLARATION = /\b(int|double|float|char|void|long|short|unsigned|const|struct|static)\s+[A-Za-z_]\w*\s*[,(]/
// a name that reads as code: camelCase, a digit or an underscore (plain words such as total or price are allowed)
const CODE_NAME = /\b[A-Za-z_]\w*\b/g
const looksLikeCode = (w: string) => /[a-z][A-Z]|\d|_/.test(w) && /[A-Za-z]/.test(w[0])
const words = (s: string) => s.toLowerCase().match(/[a-z0-9’']+/g) ?? []
const runs = (s: string, n: number) => { const w = words(s); return w.slice(0, Math.max(0, w.length - n + 1)).map((_, i) => w.slice(i, i + n).join(' ')) }

// C features a step may name only when the activity's own title, scenario or task names them (by stem: return, returns)
const FEATURES = ['static', 'return', 'void', 'recurs', 'pointer', 'address', 'global', 'local', 'loop', 'array', 'prototype']
const named = (text: string, f: string) => new RegExp(`\\b${f}`, 'i').test(text)

const all = Object.entries(STEPS).map(([id, steps]) => ({ id, steps }))
// every module has steps: Functions, Parameter Passing, Pointers
// the activities that show steps: released practice, never a reserved verification task
const functions = ACTIVITIES.filter((a) => /^[123]\./.test(a.so) && isReleased(a) && !RESERVED_IDS.has(a.id))

describe('what to do steps', () => {
  it('every step id is an activity', () => {
    expect(all.map((x) => x.id).filter((id) => !ACT[id])).toEqual([])
  })

  it('no steps of its own for a reserved verification task or an unreleased activity: they would ship in the bundle (FR-WS-07)', () => {
    expect(Object.keys(STEPS).filter((id) => !isReleased(ACT[id]) || RESERVED_IDS.has(id))).toEqual([])
  })

  it('every released practice activity in the three modules has steps', () => {
    expect(functions.filter((a) => !stepsFor(a.id, a.kind)).map((a) => a.id)).toEqual([])
  })

  it('3 or 4 short sentences, each starting with a capital and ending with a full stop', () => {
    for (const { id, steps } of [...all, { id: 'trace', steps: TRACE_STEPS }, { id: 'pointer trace', steps: POINTER_TRACE_STEPS }, { id: 'parameter trace', steps: PARAM_TRACE_STEPS }]) {
      expect(steps.length, id).toBeGreaterThanOrEqual(3)
      expect(steps.length, id).toBeLessThanOrEqual(4)
      for (const s of steps) {
        expect(s, id).toMatch(/^[A-Z][^.]*\.$|^[A-Z].*[^.]\.$/)
        expect(s.split(/\.\s/).length, `${id}: one sentence`).toBe(1)
        expect(s.length, `${id}: short`).toBeLessThanOrEqual(90)
      }
    }
  })

  it('no step gives away code', () => {
    const problems: string[] = []
    for (const a of functions) {
      const steps = stepsFor(a.id, a.kind) ?? []
      const shown = `${a.title} ${a.scenario} ${a.task}`
      const refLines = (a.ref || a.starter).split('\n').map((l) => l.trim()).filter((l) => l.length >= 8)
      const refNames = new Set((a.ref || a.starter).match(CODE_NAME) ?? [])
      const hintRuns = new Set(activityHints(a).flatMap((h) => runs(h, 6)))
      for (const s of steps) {
        if (CODE_CHARS.test(s)) problems.push(`${a.id}: code characters in "${s}"`)
        if (DECLARATION.test(s)) problems.push(`${a.id}: a declaration in "${s}"`)
        for (const l of refLines) if (s.includes(l)) problems.push(`${a.id}: a reference line in "${s}"`)
        for (const w of s.match(CODE_NAME) ?? []) if (looksLikeCode(w) && refNames.has(w) && !new RegExp(`\\b${w}\\b`).test(shown)) problems.push(`${a.id}: "${w}" is not shown in the task`)
        for (const r of runs(s, 6)) if (hintRuns.has(r)) problems.push(`${a.id}: hint text in "${s}"`)
      }
    }
    expect(problems).toEqual([])
  })

  it('a step names a C feature only when the task already does', () => {
    const problems: string[] = []
    for (const a of ACTIVITIES) {
      const shown = `${a.title} ${a.scenario} ${a.task}`
      for (const s of stepsFor(a.id, a.kind) ?? []) for (const f of FEATURES) if (named(s, f) && !named(shown, f)) problems.push(`${a.id} [${f}]: ${s}`)
    }
    expect(problems).toEqual([])
  })

  it('the check itself catches a leak', () => {
    expect(CODE_CHARS.test('Return square(n);')).toBe(true)
    expect(DECLARATION.test('Declare int square(int n) above main.')).toBe(true)
    expect(looksLikeCode('isEven') && looksLikeCode('max2') && !looksLikeCode('total')).toBe(true)
  })
})
