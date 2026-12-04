// Phase 6 diagnostic coverage probe (technical validation; not app code).
// For every released objective-level activity, realistic mistakes are applied to the reference solution (one
// operator, one occurrence at a time), each variant is graded by the real grader, and the diagnosis is recorded:
// the sub-skill it names (and through which signal), "unidentified" (CForge declines to name one), or nothing (the
// variant still passes, so it is not a mistake for this activity). Trace and memory activities get one wrong element.
// Output: JSON with every variant, used by PHASE6_DIAGNOSTIC_COVERAGE.md and tests/diagnostic-coverage.test.ts.
//   npx tsx scripts/diagnostic-coverage.ts [--out <file.json>]
import { writeFileSync } from 'node:fs'
import { ACTIVITIES } from '../src/content/bank'
import type { Activity } from '../src/content/dsl'
import { isReleased } from '../src/content/release'
import { RESERVED_VERIFICATION } from '../src/content/verificationPool'
import { grade } from '../src/engine/grading/evaluate'
import type { Submission } from '../src/services/api/types'
import { correctSubmission } from '../tests/support/replay'

/** A mistake operator: the error a student makes, the sub-skill it is evidence of, and a rewrite of one occurrence. */
export type Operator = { id: string; mistake: string; expects: string; re: RegExp; to: string | ((...m: string[]) => string) }

export const OPERATORS: Operator[] = [
  { id: 'drop-address-of', mistake: 'passes a value where an address is needed', expects: '3.1.address-of', re: /(\(|,\s*)&(\w+)/g, to: '$1$2' },
  { id: 'drop-deref-write', mistake: 'assigns to the pointer instead of the pointee', expects: '3.1.deref-write', re: /(^|[;{]\s*|\n\s*)\*(\w+)\s*=(?!=)/g, to: '$1$2 =' },
  { id: 'print-not-return', mistake: 'prints the result instead of returning it', expects: '1.4.return-not-print', re: /return ([^;]+?);(?=\s*\n\})/g, to: 'printf("%d\\n", $1);\n    return 0;' },
  { id: 'void-for-value', mistake: 'gives a function that must return nothing a return value', expects: '1.4.void-result', re: /^void (\w+)\(([^)]*)\) \{\n([\s\S]*?)\n\}/gm, to: 'int $1($2) {\n$3\n    return 0;\n}' },
  { id: 'drop-last-return', mistake: 'leaves a path without return', expects: '1.4.all-paths-return', re: /\n\s*return [^;]+;(?=\s*\n\})/g, to: '' },
  { id: 'no-base-case', mistake: 'removes the base case of a recursion', expects: '1.6.base-case', re: /\n\s*if \([^)]*\) return [^;]+;/g, to: '' },
  { id: 'call-not-smaller', mistake: 'recursive call does not move toward the base case', expects: '1.6.smaller-call', re: /\((\w+) - 1\)/g, to: '($1)' },
  { id: 'loop-no-progress', mistake: 'loop variable never changes', expects: '1.2.loop-progress', re: /; (\w+)\+\+\)/g, to: '; )' },
  { id: 'off-by-one-bound', mistake: 'loop runs one element past the end', expects: '3.2.bounds', re: /(\w+) < (n|len|size|count)\b/g, to: '$1 <= $2' },
  { id: 'drop-null-guard', mistake: 'removes the NULL check', expects: '3.5.null-guard', re: /\n\s*if \([^)]*NULL[^)]*\)[^\n]*/g, to: '' },
  { id: 'drop-free', mistake: 'forgets to free heap memory', expects: '3.3.free-once', re: /\n\s*free\([^)]*\);/g, to: '' },
  { id: 'malloc-bytes', mistake: 'requests elements as bytes', expects: '3.3.alloc-size', re: /malloc\(([^)]*?) \* sizeof\((\w+)\)\)/g, to: 'malloc($1)' },
  { id: 'int-division', mistake: 'integer division drops the decimals', expects: '1.2.numeric-types', re: /(\w+) \/ (\w+)\.0\b/g, to: '$1 / $2' },
  { id: 'uninitialized', mistake: 'reads an accumulator before giving it a value', expects: '1.5.init-before-use', re: /\bint (\w+) = 0;/g, to: 'int $1;' },
  { id: 'arrow-to-dot', mistake: 'uses . on a struct pointer', expects: '2.5.arrow-dot', re: /(\w+)->(\w+)/g, to: '$1.$2' },
  { id: 'drop-pointer-level', mistake: 'loses a pointer level in a parameter', expects: '3.4.change-callers-pointer', re: /\((\w+) \*\*(\w+)/g, to: '($1 *$2' },
  { id: 'drop-terminator', mistake: 'does not write or stop at the terminator', expects: '2.4.string-terminator', re: /\n[^\n]*= '\\0';/g, to: '' },
  { id: 'sizeof-param', mistake: 'uses sizeof on an array parameter to count elements', expects: '2.4.pass-size', re: /\b(n|len|size)\b(?=\s*;\s*\w+\+\+\))/g, to: '(int)(sizeof(a) / sizeof(a[0]))' },
  { id: 'syntax-typo', mistake: 'a missing semicolon (an unrelated slip)', expects: '(none)', re: /(\w);(\n\s*return)/g, to: '$1$2' },
  // Phase 6 completion (§3, B6-15): mistakes evidencing two of the seven partially supported sub-skills
  { id: 'drop-static', mistake: 'makes a value that must survive between calls an ordinary local', expects: '1.5.lifetime', re: /\bstatic (int|long|double)\b/g, to: '$1' },
  { id: 'ignore-param', mistake: 'returns a result that does not use the last parameter', expects: '1.2.use-params', re: /^(int|double) (\w+)\((int|double) (\w+), (int|double) (\w+)\) \{\n    return ([^;\n]*\b\6\b[^;\n]*);\n\}/gm, to: (_m: string, rt: string, f: string, t1: string, p1: string, t2: string, p2: string, e: string) => `${rt} ${f}(${t1} ${p1}, ${t2} ${p2}) {\n    return ${e.replace(new RegExp(`\\b${p2}\\b`, 'g'), '2')};\n}` },
]

const ICV = new Set(Object.values(RESERVED_VERIFICATION).flat())
const NOW = '2026-12-04T00:00:00.000Z'
const run = (a: Activity, submission: Submission) => grade({ activity: a, submission, context: 'practice', submissionNo: 1, id: 'p6', now: NOW })

export type Variant = { activity: string; objective: string; role: 'practice' | 'icv'; operator: string; expects: string; passed: boolean; status: string; subSkill: string | null; signal: string | null; pattern: string | null; candidates: string[]; diags: string[]; code?: string }

function* occurrences(src: string, op: Operator): Generator<string> {
  // the k-th match is rewritten in place (lookaheads see the whole source); $1..$9 expand to its groups
  const re = new RegExp(op.re.source, op.re.flags.includes('g') ? op.re.flags : op.re.flags + 'g')
  const total = [...src.matchAll(re)].length
  for (let k = 0; k < Math.min(total, 2); k++) {
    let i = 0
    yield src.replace(re, (match: string, ...rest: unknown[]) => {
      if (i++ !== k) return match
      const groups = rest.slice(0, -2) as (string | undefined)[]
      return typeof op.to === 'function' ? op.to(match, ...(groups as string[])) : op.to.replace(/\$(\d)/g, (_, d: string) => groups[Number(d) - 1] ?? '')
    })
  }
}

export function probe(): Variant[] {
  const out: Variant[] = []
  for (const a of ACTIVITIES.filter((x) => isReleased(x) && !x.challenge)) {
    const role = ICV.has(a.id) ? 'icv' : 'practice'
    const rec = (operator: string, expects: string, ev: ReturnType<typeof run>, code?: string) => out.push({
      activity: a.id, objective: a.so, role, operator, expects, passed: ev.passed, status: ev.passed ? 'passed' : ev.diagnosis.status,
      subSkill: ev.diagnosis.subSkill, signal: ev.diagnosis.signal, pattern: ev.diagnosis.errorPattern ?? null, candidates: ev.diagnosis.candidates, diags: ev.diagnostics.map((d) => `${d.location}:${d.severity}:${d.code}`).slice(0, 4), code,
    })
    if (a.kind === 'code' || a.kind === 'fix') {
      for (const op of OPERATORS) for (const code of occurrences(a.ref, op)) if (code !== a.ref) rec(op.id, op.expects, run(a, { kind: 'code', code }), code)
    } else if (a.kind === 'trace') {
      const right = correctSubmission(a) as { kind: 'trace'; lines: string[] }
      rec('wrong-prediction', a.skillsUsed.join('|'), run(a, { ...right, lines: right.lines.map((l, i) => (i === 0 ? l + '9' : l)) }))
      if (right.lines.length > 1) rec('swapped-lines', '1.3.call-order', run(a, { ...right, lines: [right.lines[1], right.lines[0], ...right.lines.slice(2)] }))
    } else if (a.kind === 'memory') {
      const right = correctSubmission(a) as { kind: 'memory'; cells: Record<string, string> }
      const k0 = Object.keys(right.cells)[0]
      rec('wrong-memory-cell', a.skillsUsed.join('|'), run(a, { kind: 'memory', cells: { ...right.cells, [k0]: '999' } }))
    }
  }
  return out
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('diagnostic-coverage.ts')) {
  const i = process.argv.indexOf('--out')
  const v = probe()
  if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify(v, null, 1))
  const by = (f: (x: Variant) => string) => v.reduce<Record<string, number>>((m, x) => ((m[f(x)] = (m[f(x)] ?? 0) + 1), m), {})
  console.log(`variants ${v.length}; outcome`, by((x) => x.status), 'signal', by((x) => x.signal ?? '-'))
}
