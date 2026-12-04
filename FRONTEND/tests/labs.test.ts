import { describe, expect, it } from 'vitest'
import { LABS, type Vals } from '../src/content/labs'
import { runC } from '../src/engine/c/interpreter'

const defaults = (id: string) => {
  const e = Object.values(LABS).flatMap((l) => l.experiments).find((x) => x.id === id)!
  return { e, vals: Object.fromEntries(e.controls.map((c) => [c.key, c.def])) as Vals }
}
const out = (id: string, over: Vals = {}) => {
  const { e, vals } = defaults(id)
  return runC(e.code({ ...vals, ...over }))
}

describe('laboratories', () => {
  it('include <stdlib.h> only in programs that call malloc or free', () => {
    for (const l of Object.values(LABS)) for (const e of l.experiments) {
      const { vals } = defaults(e.id)
      const variants: Vals[] = e.controls.flatMap((c): Vals[] => (c.type === 'select' ? c.options.map((o) => ({ [c.key]: o.value })) : c.type === 'toggle' ? [{ [c.key]: true }, { [c.key]: false }] : []))
      for (const v of variants.length ? variants : [{}]) {
        const code = e.code({ ...vals, ...v })
        expect(/\b(malloc|free)\s*\(/.test(code), `${e.id} ${JSON.stringify(v)}`).toBe(code.includes('<stdlib.h>'))
      }
    }
  })
  it('FR-PG-01, Appendix C, D1: each of the 17 technical objectives has a playground; SO 1.2 has its own', () => {
    const ex = Object.values(LABS).flatMap((l) => l.experiments)
    const technical = ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '3.1', '3.2', '3.3', '3.4', '3.5', '2.1', '2.2', '2.3', '2.4', '2.5', '2.6']
    for (const so of technical) expect(ex.some((e) => e.so.includes(so as never)), so).toBe(true)
    expect(ex.filter((e) => e.so.includes('1.2' as never)).map((e) => e.id)).toEqual(['body'])
    expect(ex.filter((e) => e.so.includes('1.3' as never)).map((e) => e.id).sort()).toEqual(['args', 'order'])
  })
  it('every experiment has one predict-first question and answer', () => {
    for (const l of Object.values(LABS)) for (const e of l.experiments) expect(e.predict.q.length > 20 && e.predict.a.length > 20, e.id).toBe(true)
  })
  // the revealed answers must be true when the experiment runs with its default controls
  it('the predict-first answers match the real run', () => {
    expect(out('proto').output).toBe('12\n')
    expect(out('proto', { place: 'above' }).output).toBe('12\n')
    expect(out('proto', { place: 'none' }).compileErrors.map((d) => d.code)).toEqual(['E_NO_PROTOTYPE'])
    expect(out('proto', { call: 'one' }).compileErrors.map((d) => d.code)).toEqual(['E_ARG_COUNT'])
    expect(out('args').output).toBe('9\n')
    expect(out('body').output).toBe('8\n')
    expect(out('body', { body: 'local' }).output).toBe('8\n')
    expect(out('body', { x: 9 }).output).toBe('9\n')
    expect(out('body', { body: 'missing' }).warnings.map((w) => w.code)).toEqual(['W_NO_RETURN'])
    expect(out('body', { body: 'missing' }).output).not.toBe('8\n')
    expect(out('retprint').output).toBe('14\nr = 0\n')
    expect(out('scope').output).toBe('100 1\n')
    expect(out('scope', { kind: 'static' }).output).toBe('100 2\n')
    expect(out('rec').output).toBe('6\n')
    expect(Math.max(...out('rec').snapshots.map((s) => s.frames.filter((f) => f.fn === 'fact').length))).toBe(3)
    expect(out('order').output).toBe('a start\n b start\n b end\na end\n')
    expect(out('aim').output.split('\n')[0]).toBe('1 42 3')
    expect(out('arith').output).toBe('a[2] via pointer = 30\n')
    expect(out('heap').runtimeError).toBeUndefined()
    expect(out('dbl').output).toBe('1\n')
    expect(out('dbl', { mode: 'double' }).output).toBe('99\n')
    expect(out('break').runtimeError).toBeTruthy()
    expect(out('value').output).toBe('inside: 14\nmain: 7\n')
    expect(out('value', { same: false }).output).toBe('inside: 14\nmain: 7\n')
    expect(out('value', { mode: 'return' }).output).toBe('inside: 14\nmain: 14\n')
    for (const mode of ['copy', 'return']) expect(defaults('value').e.code({ ...defaults('value').vals, mode }), 'pass by value only').not.toMatch(/int\s*\*|&/)
    expect(out('copy').output).toBe('50\n')
    expect(out('copy', { mode: 'addr' }).output).toBe('60\n')
    expect(out('arr').output).toContain('inside: sizeof(a) = 8')
    expect(out('arr').output).toContain('0 6 7')
    expect(out('struct').output).toBe('1 2\n')
    expect(out('struct', { mode: 'ptr' }).output).toBe('6 2\n')
    expect(out('const').compileErrors.length).toBeGreaterThan(0)
    expect(out('cb').output).toBe('9\n')
    expect(out('cb', { f: 'negate' }).output).toBe('-3\n')
    expect(out('cb', { f: 'twice' }).output).toBe('6\n')
  })
})
