import { ACTIVITIES, BY_SO } from '../src/content/bank/index'
import { assemble } from '../src/content/dsl'
import { runC } from '../src/engine/c/interpreter'
let bad = 0
const counts: Record<string, number> = {}
for (const a of ACTIVITIES) {
  counts[a.so] = (counts[a.so] ?? 0) + 1
  const tests = a.mode === 'program' ? [undefined] : a.tests
  if (a.mode === 'function' && a.tests.length < 2) { console.log('FEW TESTS', a.id); bad++ }
  for (const t of tests) {
    const src = assemble(a, a.ref, t as any)
    let r
    try { r = runC(src, { record: false }) } catch (e) { console.log('CRASH', a.id, (e as Error).message); bad++; continue }
    const traceCrashOk = a.kind === 'trace' && a.so === '3.5'
    if (r.compileErrors.length || (r.runtimeError && !traceCrashOk) || r.warnings.some(w => w.code === 'W_LEAK' || w.code === 'W_UNINIT_READ' || w.code==='W_NO_RETURN')) {
      bad++
      console.log('REF FAIL', a.id, a.title, r.compileErrors.map(e => e.code + ':' + e.line + ' ' + e.msg).join(' | '), r.runtimeError?.msg ?? '', r.warnings.map(w=>w.code).join(','))
      if (r.compileErrors.length) console.log(src.split('\n').map((l,i)=>(i+1)+': '+l).join('\n'))
    }
    if (!r.output.trim()) { console.log('EMPTY OUTPUT', a.id) }
  }
  for (const c of a.checks) {
    if (c.special) continue
    const m = new RegExp(c.re, c.flags ?? 'm').test(a.ref)
    if (m !== c.must) { bad++; console.log('CHECK FAIL on ref', a.id, c.msg) }
  }
  // starter should not already pass (for code/fix)
  if (a.kind !== 'trace') {
    let pass = true
    for (const t of tests) {
      const exp = runC(assemble(a, a.ref, t as any), { record: false }).output
      let got
      try { got = runC(assemble(a, a.starter, t as any), { record: false }) } catch (e) { console.log('CRASH starter', a.id, (e as Error).message); pass = false; continue }
      if (got.output !== exp || got.compileErrors.length || got.runtimeError) pass = false
    }
    const checksOk = a.checks.filter(c=>!c.special).every(c => new RegExp(c.re, c.flags ?? 'm').test(a.starter) === c.must)
    if (pass && checksOk) console.log('STARTER ALREADY PASSES', a.id, a.title)
  }
}
console.log(counts, 'total', ACTIVITIES.length, 'bad', bad)
for (const [so, list] of Object.entries(BY_SO)) {
  const d = { easy: 0, medium: 0, hard: 0 } as any
  list.forEach(a => d[a.diff]++)
  if (d.easy !== 5 || d.medium !== 5 || d.hard !== 5) console.log('DIST', so, d)
}
