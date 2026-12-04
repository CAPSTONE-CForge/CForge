// Phase 6 completion §9 (NFR-REL-08): CForge's C interpreter against GCC on the same programs.
// Programs: every released activity's reference solution (and every integrated challenge and fixture-form task), each
// assembled with each of its tests exactly as the grader does, plus the targeted programs in scripts/gcc-programs. Each program is compiled
// with GCC (-std=c11 -O0 -Wall -Wextra), run with the test's input, and its stdout compared with the interpreter's output
// (exact, then after the grader's own normalization). Programs that GCC warns about are listed (possible UB / portability).
//   npx tsx scripts/gcc-compare.ts <out-dir>   (GCC from CFORGE_GCC, default C:/msys64/ucrt64/bin/gcc.exe)
// Report: docs/research/PHASE6_GCC_COMPARISON.md; evidence in docs/research/phase6-evidence/gcc-comparison.txt.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { ACTIVITIES } from '../src/content/bank/index'
import { isReleased } from '../src/content/release'
import { CHALLENGES } from '../src/content/challenges'
import { FIXTURE_FORMS } from '../src/content/formal/fixtures'
import { runC } from '../src/engine/c/interpreter'
import { assembleProgram, normalizeOutput } from '../src/engine/grading/harness'
const out = process.argv[2]
const here = decodeURIComponent(new URL('.', import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1') + 'gcc-programs'
const GCC = process.env.CFORGE_GCC ?? 'C:/msys64/ucrt64/bin/gcc.exe'
// the compiler's own directory first on PATH, so the programs find its runtime libraries
const env = { ...process.env, PATH: `${GCC.slice(0, Math.max(GCC.lastIndexOf('/'), GCC.lastIndexOf('\\')))};${process.env.PATH}` }
mkdirSync(`${out}/build`, { recursive: true })
const version = execFileSync(GCC, ['--version'], { env }).toString().split('\n')[0]
const HEAD = '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n#include <stdbool.h>\n#include <ctype.h>\n'

type Case = { id: string; category: string; src: string; stdin?: string; expect?: string }
const cases: Case[] = []
const bank = [...ACTIVITIES.filter(isReleased), ...CHALLENGES, ...FIXTURE_FORMS().flatMap((f: any) => f.tasks.map((t: any) => t.activity))]
for (const a of bank) {
  if (!['code', 'fix', 'trace'].includes(a.kind)) continue
  const tests = a.kind === 'trace' || a.mode === 'program' ? (a.tests.length ? a.tests : [{ id: 'run' }]) : a.tests
  for (const t of tests) cases.push({ id: `${a.id}/${t.id}`, category: `SO ${a.so ?? a.challenge?.category ?? 'form'}`, src: assembleProgram(a.mode, a.ref, t.main), stdin: t.stdin })
}
for (const f of readdirSync(here).filter((x) => x.endsWith('.c')).sort()) {
  const src = readFileSync(`${here}/${f}`, 'utf8')
  cases.push({ expect: /^\/\/ expect: (.*)$/m.exec(src)?.[1], id: `extra/${f}`, category: `extra: ${/^\/\/ category: (.*)$/m.exec(src)?.[1] ?? f}`, src, stdin: /^\/\/ stdin: (.*)$/m.exec(src)?.[1]?.replace(/\\n/g, '\n') })
}

const rows: { id: string; category: string; result: string; detail?: string }[] = []
let n = 0
for (const c of cases) {
  const base = `${out}/build/c${n++}`
  const src = /#include\s*<stdio\.h>/.test(c.src) ? c.src : HEAD + c.src
  writeFileSync(`${base}.c`, src)
  const cc = spawnSync(GCC, ['-std=c11', '-O0', '-Wall', '-Wextra', '-Wno-unused-parameter', '-Wno-unused-variable', '-Wno-unused-function', '-o', `${base}.exe`, `${base}.c`, '-lm'], { env, encoding: 'utf8' })
  if (cc.status !== 0) { rows.push({ id: c.id, category: c.category, result: 'gcc-compile-error', detail: cc.stderr.split('\n').find((l) => /error/.test(l))?.replace(/.*c\d+\.c:/, '') }); continue }
  const warn = cc.stderr.split('\n').filter((l) => /warning:/.test(l)).map((l) => l.replace(/.*c\d+\.c:/, '')).join(' | ')
  const g = spawnSync(`${base}.exe`, [], { input: c.stdin ?? '', env, encoding: 'utf8', timeout: 5000 })
  const r = runC(c.src, { record: false, stdin: c.stdin })
  const gOut = (g.stdout ?? '').replace(/\r\n/g, '\n')
  const iOut = r.output
  let result: string
  if (r.compileErrors.length) result = 'interpreter-compile-error'
  else if (r.runtimeError) result = g.status === 0 ? 'interpreter-runtime-error-only' : 'both-runtime-error'
  else if (g.status !== 0 && g.status !== null) result = 'gcc-nonzero-exit'
  else if (gOut === iOut) result = 'identical'
  else if (normalizeOutput(gOut) === normalizeOutput(iOut)) result = 'equal-after-normalization'
  else result = 'DIFFERENT'
  if (c.expect) result = `documented-limit (${result})`
  rows.push({ id: c.id, category: c.category, result, detail: [result === 'DIFFERENT' ? `gcc=${JSON.stringify(gOut.slice(0, 120))} interp=${JSON.stringify(iOut.slice(0, 120))}` : '', r.compileErrors[0]?.msg ?? r.runtimeError?.msg ?? '', warn ? `gcc warnings: ${warn}` : ''].filter(Boolean).join(' ; ') || undefined })
}
const tally = rows.reduce<Record<string, number>>((t, r) => ((t[r.result] = (t[r.result] ?? 0) + 1), t), {})
const byCat = new Map<string, Record<string, number>>()
for (const r of rows) { const t = byCat.get(r.category) ?? {}; t[r.result] = (t[r.result] ?? 0) + 1; byCat.set(r.category, t) }
const warned = rows.filter((r) => /gcc warnings/.test(r.detail ?? ''))
const report = [
  `CForge interpreter vs GCC (NFR-REL-08), ${new Date().toISOString()}`,
  `Compiler: ${version}; flags: -std=c11 -O0 -Wall -Wextra (unused-* warnings off); Windows 11, MSYS2 UCRT64.`,
  `Programs: ${cases.length} (released reference solutions with each test's main, integrated challenges, fixture-form tasks, ${cases.filter((c) => c.id.startsWith('extra/')).length} targeted extra programs).`,
  `Result: ${JSON.stringify(tally)}`, '',
  'By category:', ...[...byCat].map(([k, v]) => `  ${k}: ${JSON.stringify(v)}`), '',
  'Not identical (all):', ...rows.filter((r) => r.result !== 'identical').map((r) => `  ${r.result} | ${r.id} | ${r.detail ?? ''}`), '',
  `GCC warnings on identical programs (${warned.length}):`, ...warned.filter((r) => r.result === 'identical').map((r) => `  ${r.id} | ${r.detail}`),
].join('\n')
writeFileSync(`${out}/gcc-comparison.txt`, report + '\n')
writeFileSync(`${out}/gcc-comparison.json`, JSON.stringify({ version, rows }, null, 1))
console.log(report.split('\n').slice(0, 40).join('\n'))
