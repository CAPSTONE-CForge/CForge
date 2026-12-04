// Trace-divergence diagnosis (§8.4): for code that runs but behaves wrongly, run the student's code and the
// reference on the same test, compare their caller-visible event sequences, find the FIRST step where they
// differ, and map the construct at that step to a sub-skill. Returns null when no rule applies — the
// grader then reports "could not identify a specific sub-skill". DOM-free.
// Messages never contain expected values, and for hidden tests they do not name anything from the test.
import type { SubSkillId } from '../../services/api/types'
import type { Activity, Test } from '../../content/dsl'
import { chunks } from '../../content/dsl'
import { allowedFor } from '../../content/tagging'
import { runC, type TraceEvent } from '../c/interpreter'
import { assembleProgram } from './harness'
import { designGaps } from './criteria'
import type { DivergenceFinding } from './diagnose'

type Ev = TraceEvent & { i: number }

/** Events a caller can observe: calls, returns, writes into the caller / heap / globals, output, heap ops. */
function observable(trace: TraceEvent[], studentFns: Set<string>): Ev[] {
  return trace
    .map((e, i) => ({ ...e, i }))
    .filter((e) => {
      if (e.k === 'input') return false
      if (e.k === 'write') return e.via === 'pointer' || e.region === 'heap' || e.region === 'global' || !studentFns.has(e.owner)
      return true
    })
}

const key = (e: Ev) => {
  switch (e.k) {
    case 'call': return `call:${e.fn}(${e.args.join(',')})`
    case 'ret': return `ret:${e.fn}=${e.value ?? ''}`
    case 'write': return `w:${e.target}@${e.owner}=${e.value}`
    case 'out': return `out:${e.text}`
    case 'heap': return `h:${e.op}:${e.size ?? ''}`
    default: return e.k
  }
}

const isNum = (s?: string) => !!s && /^-?\d+(\.\d+)?$/.test(s)

type StepContext = { fn?: string; pick?: (cands: SubSkillId[], detail: string) => DivergenceFinding | null }

export function findDivergence(a: Activity, code: string, test: Test | undefined): DivergenceFinding | null {
  const ctx: StepContext = {}
  const found = firstStepRule(a, code, test, ctx)
  if (found || !ctx.fn || !ctx.pick) return found
  // No rule recognised the step itself. The function the step belongs to is then compared with the reference function
  // of the same name, and only an unambiguous design gap is named (PHASE6_BUG_FIXES.md B6-15).
  const gap = designGaps(code, a.ref, ctx.fn)
  if (gap.plainLocal) return ctx.pick(['1.5.lifetime'], `${ctx.fn} declares ${gap.plainLocal} as an ordinary local variable, so it is created again, with its starting value, on every call. Here it has to keep its value from one call to the next.`)
  if (gap.unreadParam) return ctx.pick(['1.2.use-params'], `${ctx.fn} never uses its parameter ${gap.unreadParam}, so its result cannot depend on the value it receives.`)
  return null
}

function firstStepRule(a: Activity, code: string, test: Test | undefined, ctx: StepContext): DivergenceFinding | null {
  const studentFns = new Set(chunks(code).filter((c) => c.kind === 'fn' && c.name !== 'main').map((c) => c.name!))
  if (a.mode === 'program') studentFns.add('main')
  const given = new Set(chunks(a.ref).filter((c) => c.kind === 'fn' && c.given).map((c) => c.name!))
  const ref = runC(assembleProgram(a.mode, a.ref, test?.main), { record: false, stdin: test?.stdin })
  const stu = runC(assembleProgram(a.mode, code, test?.main), { record: false, stdin: test?.stdin })
  if (ref.compileErrors.length || stu.compileErrors.length || stu.runtimeError) return null
  const R = observable(ref.trace, studentFns)
  const S = observable(stu.trace, studentFns)
  let i = 0
  while (i < R.length && i < S.length && key(R[i]) === key(S[i])) i++
  if (i >= R.length && i >= S.length) return null
  const r = R[i]
  const s = S[i]
  const allowed = new Set([...allowedFor(a), ...a.skillsUsed])
  const hidden = !!test?.hidden
  const where = test ? (hidden ? 'In a hidden test' : `In “${test.name}”`) : 'In your program'
  const line = s?.line ?? r?.line
  const at = line ? ` at line ${line}` : ''
  const pick = (cands: SubSkillId[], detail: string, pattern?: string): DivergenceFinding | null => {
    const id = cands.find((c) => allowed.has(c))
    return id ? { subSkill: id, pattern, line, step: i, detail: `${where}, the first step where your program behaves differently from the expected behaviour is${at}: ${detail}` } : null
  }
  // The student's function the diverging step belongs to, for the design comparison in findDivergence: the function
  // returning, printing or writing (a static local's write is owned by "global", so the writer counts). Functions given
  // with the task are not the student's design.
  const owner = (e?: Ev) => (!e ? undefined : e.k === 'ret' || e.k === 'out' || e.k === 'write' ? e.fn : undefined)
  const stepFn = [owner(s), owner(r)].find((f) => !!f && studentFns.has(f) && !given.has(f))
  if (stepFn) { ctx.fn = stepFn; ctx.pick = (c, d) => pick(c, d) }
  // the student's events since the last matching step (including the callee's local writes)
  const from = i > 0 ? (S[i - 1]?.i ?? 0) : 0
  const to = s?.i ?? stu.trace.length
  const recent = stu.trace.slice(from, to + 1)

  // 1. the caller's data should change through a pointer
  if (r?.k === 'write' && r.via === 'pointer') {
    const what = hidden ? 'the caller’s data' : `the caller’s ${r.target}`
    const local = recent.find((e) => e.k === 'write' && e.via !== 'pointer' && studentFns.has(e.owner))
    const msg = local ? `${what} should change through the pointer, but your code changes ${hidden ? 'a local copy' : `the local ${(local as { target: string }).target}`} instead.` : `${what} should change through the pointer here.`
    if (/\./.test(r.target)) return pick(['2.5.struct-pointer', '2.5.arrow-dot'], msg, 'M_STRUCT_COPY')
    if (r.value.startsWith('&') || r.value === 'NULL') return pick(['3.4.change-callers-pointer', '3.4.ptr-levels'], msg, 'M_DOUBLE_PTR')
    if (/\[\d+\]/.test(r.target)) return pick(['2.4.array-is-pointer', '3.2.ptr-arith', '3.2.bounds', '3.1.deref-write'], msg)
    return pick(['2.2.write-through-param', '3.1.deref-write', '2.1.copy-semantics'], msg, 'M_DEREF_MISSING')
  }
  // 2. a function hands back a different value
  if (r?.k === 'ret' && studentFns.has(r.fn)) {
    const printed = recent.some((e) => e.k === 'out' && e.fn === r.fn)
    if (printed || (s?.k === 'out' && s.fn === r.fn)) return pick(['1.4.return-not-print'], `${r.fn} prints a value where it should hand it back with return.`, 'M_PRINT_NOT_RETURN')
    if (s?.k === 'ret' && s.fn === r.fn) {
      if (isNum(r.value) && isNum(s.value) && /\./.test(r.value ?? '') && !/\./.test(s.value ?? '')) return pick(['1.2.numeric-types'], `${r.fn} returns a value without the decimals the result needs.`, 'M_INT_DIV')
      if (s.value === '?' || s.value === undefined) return pick(['1.4.all-paths-return'], `${r.fn} reaches its end on this path without returning a value.`, 'M_NO_RETURN')
    }
    return null
  }
  // 3. output differs
  if (r?.k === 'out' || s?.k === 'out') {
    const outs = (l: Ev[]) => l.filter((e) => e.k === 'out').map((e) => (e as { text: string }).text).sort().join('')
    if (outs(R) === outs(S) && outs(R).length) return pick(['1.3.call-order'], 'the same lines are printed, but in a different order — follow where each call returns.', 'M_CALL_ORDER')
    if (s?.k === 'out' && studentFns.has(s.fn) && R.some((e) => e.k === 'ret' && e.fn === s.fn && e.value !== undefined)) return pick(['1.4.return-not-print'], `${s.fn} prints instead of returning its result.`, 'M_PRINT_NOT_RETURN')
    return null
  }
  // 4. a call is missing or has different arguments
  if (r?.k === 'call') {
    const sameFnCalled = S.some((e) => e.k === 'call' && e.fn === r.fn)
    if (!sameFnCalled) {
      if (r.viaPointer) return pick(['2.6.call-callback'], 'the function received as a parameter is never called.', 'M_CALLBACK')
      if (given.has(r.fn) || !studentFns.has(r.fn)) return pick(['1.3.reuse-helpers'], `the helper ${hidden ? '' : r.fn + ' '}is never called.`.replace('  ', ' '), 'M_REUSE_HELPER')
    }
    if (s?.k === 'call' && s.fn === r.fn && studentFns.has(r.fn) && R.filter((e) => e.k === 'call' && e.fn === r.fn).length > 1) {
      return pick(['1.6.smaller-call', '1.6.base-case'], 'the recursive call does not move toward the base case the way it should.')
    }
    return null
  }
  // 5. heap operations
  if (r?.k === 'heap') {
    if (r.op === 'free' && !S.some((e) => e.k === 'heap' && e.op === 'free' && e.i >= (s?.i ?? 0))) return pick(['3.3.free-once'], 'a heap block that should be released is never freed.', 'M_LEAK')
    if ((r.op === 'malloc' || r.op === 'calloc') && s?.k === 'heap' && s.op === r.op && s.size !== r.size) return pick(['3.3.alloc-size'], 'the heap block requested has a different size than the task needs.', 'M_SIZEOF_MALLOC')
  }
  return null
}
