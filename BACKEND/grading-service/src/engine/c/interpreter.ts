// CForge C-subset interpreter with step-by-step memory snapshots.
// Addresses are SIMULATED for teaching. Undefined behaviour (uninitialized reads, dangling pointers,
// out-of-bounds access, use-after-free) is detected and reported instead of silently running.
import type { CType, DeclItem, Diag, Expr, FuncDecl, Stmt } from './ast'
import { isArith, isFloatT, typeStr } from './ast'
import { CompileError, parse, sizeOfStatic, alignStatic, type Program } from './parser'
import { explainStep, type StepExplanation, type StepFacts, type VarInfo } from './explain'

export class RuntimeErr extends Error {
  code: string
  line: number
  constructor(code: string, msg: string, line: number) {
    super(msg)
    this.code = code
    this.line = line
  }
}

export type VarView = {
  name: string
  addr: number
  type: string
  kind: 'scalar' | 'ptr' | 'arr' | 'struct' | 'fnptr'
  display: string
  uninit?: boolean
  ptr?: number // pointer target address
  ptrLabel?: string
  ptrState?: 'ok' | 'null' | 'uninit' | 'dangling' | 'freed' | 'invalid'
  children?: VarView[]
  changed?: boolean
  isParam?: boolean
  str?: string
}
export type FrameView = { id: number; fn: string; line: number; vars: VarView[]; retVal?: string }
export type HeapView = { addr: number; size: number; alive: boolean; label: string; elemType?: string; cells: VarView[] }
export type Snapshot = {
  step: number
  line: number
  fn: string
  narration: string[]
  frames: FrameView[]
  globals: VarView[]
  heap: HeapView[]
  out: string
  kind: 'stmt' | 'enter' | 'return' | 'cond' | 'error' | 'end'
  /** What this step does, why, how it works and its effect (the visualizer shows it and the voice-over reads it). */
  explain?: StepExplanation
}
/** Structured execution events (always collected, even without snapshots). Used to compare a student's
 *  run with the reference run step by step (trace-divergence diagnosis). */
export type TraceEvent =
  | { k: 'call'; fn: string; depth: number; line: number; args: string[]; viaPointer?: boolean }
  | { k: 'ret'; fn: string; depth: number; line: number; value?: string }
  | { k: 'write'; fn: string; depth: number; line: number; target: string; owner: string; value: string; via: 'direct' | 'pointer' | 'init'; region: 'stack' | 'heap' | 'global' | 'str' | 'code' }
  | { k: 'out'; fn: string; depth: number; line: number; text: string }
  | { k: 'heap'; fn: string; depth: number; line: number; op: 'malloc' | 'calloc' | 'realloc' | 'free'; size?: number; block: string }
  | { k: 'input'; fn: string; depth: number; line: number; target: string; value: string }
export type RunResult = {
  ok: boolean
  compileErrors: Diag[]
  runtimeError?: Diag
  warnings: Diag[]
  output: string
  snapshots: Snapshot[]
  truncated: boolean
  /** FR-EXE-09: the execution exceeded the step limit (reported as a probable infinite loop). */
  timedOut?: boolean
  exitCode?: number
  leaks: number
  trace: TraceEvent[]
}

const GARBAGE_PTR = 0xcccccccc
const GARBAGE_INT = -858993460
const STACK_TOP = 0x7ffe0000
const HEAP_BASE = 0x5000
const HEAP_LIMIT = 0x45000 // 256 KiB of simulated heap; beyond it malloc, calloc and realloc return NULL (decision D9)
/** Decision D9: the most characters one execution may print; past it the run stops with E_OUTPUT_LIMIT. */
export const OUTPUT_LIMIT = 10_000
const GLOBAL_BASE = 0x1000
const STR_BASE = 0x2400
const CODE_BASE = 0x0400
const GAP = 16

type Val = { t: CType; v: number; sv?: number[]; lit?: boolean }
type Region = { id: number; kind: 'stack' | 'heap' | 'global' | 'str' | 'code'; base: number; size: number; alive: boolean; label: string; frameId?: number; elem?: CType; owner?: string }
type Binding = { name: string; t: CType; addr: number; region: Region; isParam?: boolean }
type Frame = { id: number; fn: FuncDecl; scopes: Map<string, Binding>[]; order: Binding[]; line: number; retVal?: string }
type LV = { addr: number; t: CType; isConst: boolean; name?: string }

class ReturnSig { val?: Val; constructor(v?: Val) { this.val = v } }
class BreakSig {}
class ContSig {}

/** FR-EXE-03: file input/output names, reported as unsupported when the program uses them without declaring them itself. */
const FILE_IO = new Set(['FILE', 'fopen', 'freopen', 'fclose', 'fprintf', 'fscanf', 'fread', 'fwrite', 'fseek', 'ftell', 'rewind', 'feof', 'ferror', 'fgetc', 'fputc', 'fgets', 'fputs', 'getc', 'putc', 'tmpfile', 'stderr'])
const BUILTINS = new Set([
  'printf', 'puts', 'putchar', 'malloc', 'calloc', 'realloc', 'free', 'strlen', 'strcpy', 'strncpy', 'strcmp', 'strcat',
  'abs', 'toupper', 'tolower', 'isdigit', 'isalpha', 'isupper', 'islower', 'isspace', 'sqrt', 'pow', 'fabs', 'exit', 'scanf', 'getchar', 'memset',
])

export function hex(a: number) {
  return '0x' + a.toString(16).padStart(4, '0')
}

/** C's %e: d.dddddde±XX, the exponent with at least two digits (JavaScript writes e+4). */
export function cExp(v: number, prec: number): string {
  if (!Number.isFinite(v)) return String(v)
  return v.toExponential(prec).replace(/e([+-])(\d)$/, 'e$10$2')
}

/** C's %g: precision P (0 counts as 1) significant digits; %e style when the exponent X is below -4 or at least P,
 *  otherwise %f style with P-1-X decimals; trailing zeros (and a trailing point) removed (GCC comparison, B6-19). */
export function cGeneral(v: number, prec: number): string {
  if (!Number.isFinite(v)) return String(v)
  const p = prec === 0 ? 1 : prec
  if (v === 0) return Object.is(v, -0) ? '-0' : '0'
  const x = Number(v.toExponential(p - 1).split('e')[1])
  const trim = (s: string) => (s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s)
  if (x < -4 || x >= p) {
    const [m, e] = cExp(v, p - 1).split('e')
    return `${trim(m)}e${e}`
  }
  return trim(v.toFixed(p - 1 - x))
}

function fmtNum(t: CType, v: number) {
  if (isFloatT(t)) {
    if (!isFinite(v)) return String(v)
    const s = Number(v.toFixed(6)).toString()
    return s.includes('.') || s.includes('e') ? s : s + '.0'
  }
  if (t.k === 'char') {
    const code = v & 0xff
    const ch = code === 0 ? '\\0' : code === 10 ? '\\n' : code >= 32 && code < 127 ? String.fromCharCode(code) : '?'
    return `'${ch}' (${v})`
  }
  return String(v)
}

export type RunOptions = { maxSteps?: number; maxSnapshots?: number; record?: boolean; stdin?: string }

export function runC(src: string, opts: RunOptions = {}): RunResult {
  const res: RunResult = { ok: false, compileErrors: [], warnings: [], output: '', snapshots: [], truncated: false, leaks: 0, trace: [] }
  let prog: Program
  try {
    prog = parse(src)
    staticChecks(prog, res)
  } catch (e) {
    if (e instanceof CompileError) {
      res.compileErrors.push({ code: e.code, msg: e.message, line: e.line, severity: 'error' })
      return res
    }
    throw e
  }
  // an unsupported construct makes the other messages noise (for example FILE and fopen both "undeclared")
  if (res.compileErrors.some((d) => d.code === 'E_UNSUPPORTED')) res.compileErrors = res.compileErrors.filter((d) => d.code === 'E_UNSUPPORTED')
  if (res.compileErrors.length) return res
  const m = new Machine(prog, res, opts)
  m.run()
  return res
}

// ---------------- static checks (run before execution, like a compiler would) -----------------
function staticChecks(p: Program, res: RunResult) {
  const main = p.funcs.get('main')
  if (!main || !main.body) {
    res.compileErrors.push({ code: 'E_NO_MAIN', msg: "undefined reference to 'main' — the program needs an int main(void) function", line: 1, severity: 'error' })
  }
  for (const cs of p.callSites) {
    const fd = p.funcs.get(cs.name)
    if (fd && fd.firstPos > cs.pos) {
      res.compileErrors.push({
        code: 'E_NO_PROTOTYPE',
        msg: `implicit declaration of function '${cs.name}' — it is called before it is declared. Add a prototype above, or define it earlier.`,
        line: cs.line,
        severity: 'error',
      })
    }
  }
  for (const c of p.exprStmtCalls) {
    const fd = p.funcs.get(c.name)
    if (fd && fd.ret.k !== 'void') {
      res.warnings.push({ code: 'W_UNUSED_RETURN', msg: `the value returned by '${c.name}' is ignored (it returns ${typeStr(fd.ret)})`, line: c.line, severity: 'warning' })
    }
  }
  // scope resolution
  const globals = new Set(p.globals.map((g) => g.name))
  for (const fd of p.funcs.values()) {
    if (!fd.body) continue
    const scopes: Set<string>[] = [new Set(fd.params.map((x) => x.name!).filter(Boolean))]
    const declared = (n: string) => scopes.some((s) => s.has(n)) || globals.has(n) || p.funcs.has(n) || BUILTINS.has(n)
    const ex = (e: Expr | undefined): void => {
      if (!e) return
      switch (e.k) {
        case 'id':
          if (!declared(e.name) && FILE_IO.has(e.name)) {
            if (!res.compileErrors.some((d) => d.code === 'E_UNSUPPORTED')) res.compileErrors.push({ code: 'E_UNSUPPORTED', msg: `File input/output ('${e.name}') is not supported by the CForge simulator. Read with scanf or getchar and write with printf.`, line: e.line, severity: 'error' })
            return
          }
          if (!declared(e.name)) {
            const owner = [...p.funcs.values()].find((f) => f !== fd && f.body && containsDecl(f.body, e.name, f))
            res.compileErrors.push({
              code: owner ? 'E_SCOPE' : 'E_UNDECLARED',
              msg: owner
                ? `'${e.name}' undeclared in '${fd.name}' — it exists only inside '${owner.name}'. Local variables are not visible in other functions; pass it as a parameter.`
                : `'${e.name}' undeclared (first use in this function)`,
              line: e.line,
              severity: 'error',
            })
          }
          return
        case 'bin': case 'assign': case 'comma': ex(e.l); ex(e.r); return
        case 'un': case 'cast': case 'sizeofE': ex(e.e); return
        case 'mem': ex(e.e); return
        case 'tern': ex(e.c); ex(e.a); ex(e.b); return
        case 'call': ex(e.f); e.args.forEach(ex); return
        case 'idx': ex(e.a); ex(e.i); return
        case 'init': e.items.forEach((i) => ex(i.e)); return
      }
    }
    const st = (s: Stmt | undefined): void => {
      if (!s) return
      switch (s.k) {
        case 'block': scopes.push(new Set()); s.body.forEach(st); scopes.pop(); return
        case 'decl': for (const it of s.items) { ex(it.init); scopes[scopes.length - 1].add(it.name) } return
        case 'expr': ex(s.e); return
        case 'if': ex(s.c); st(s.a); st(s.b); return
        case 'while': case 'dowhile': ex(s.c); st(s.body); return
        case 'for': scopes.push(new Set()); st(s.init); ex(s.c); ex(s.step); st(s.body); scopes.pop(); return
        case 'ret': ex(s.e); return
        case 'switch': ex(s.e); st(s.body); return
        case 'case': ex(s.v); return
      }
    }
    st(fd.body)
    void scopes
  }
}
function containsDecl(s: Stmt, name: string, f: FuncDecl): boolean {
  if (f.params.some((p) => p.name === name)) return true
  const walk = (x: Stmt | undefined): boolean => {
    if (!x) return false
    switch (x.k) {
      case 'block': return x.body.some(walk)
      case 'decl': return x.items.some((i) => i.name === name)
      case 'if': return walk(x.a) || walk(x.b)
      case 'while': case 'dowhile': return walk(x.body)
      case 'for': return walk(x.init) || walk(x.body)
      case 'switch': return walk(x.body)
    }
    return false
  }
  return walk(s)
}

// ---------------- machine -----------------
class Machine {
  p: Program
  res: RunResult
  cells = new Map<number, { t: CType; v: number | undefined }>()
  regions: Region[] = []
  frames: Frame[] = []
  globalScope = new Map<string, Binding>()
  globalOrder: Binding[] = []
  statics = new Map<string, Binding>()
  stackTop = STACK_TOP
  heapTop = HEAP_BASE
  globalTop = GLOBAL_BASE
  strTop = STR_BASE
  strCache = new Map<Expr, number>()
  fnAddr = new Map<string, number>()
  fnByAddr = new Map<number, string>()
  regionSeq = 1
  frameSeq = 1
  heapSeq = 1
  steps = 0
  /** Pointee type of the variable a malloc result is being stored into (declaration or assignment), when known. */
  allocTarget?: CType
  maxSteps: number
  maxSnaps: number
  record: boolean
  events: string[] = []
  /** Trace events before this index belong to earlier steps. */
  traceMark = 0
  /** Each variable's value as the previous step left it (the "before" of the next explanation). */
  beforeVals = new Map<Binding, string>()
  prevDisplay = new Map<number, string>()
  warnedUninit = new Set<number>()
  curLine = 0
  out = ''

  input = ''
  inPos = 0
  /** Record a structured trace event (fn/depth/line default to the current position). */
  ev(e: Record<string, unknown>) {
    if (this.res.trace.length > 20000) return
    this.res.trace.push({ fn: this.frame?.fn.name ?? 'main', depth: this.frames.length, line: this.curLine, ...e } as TraceEvent)
  }

  constructor(p: Program, res: RunResult, opts: RunOptions) {
    this.p = p
    this.res = res
    this.maxSteps = opts.maxSteps ?? 200000
    this.maxSnaps = opts.maxSnapshots ?? 1200
    this.record = opts.record ?? true
    this.input = opts.stdin ?? ''
    let a = CODE_BASE
    for (const name of p.funcs.keys()) {
      this.fnAddr.set(name, a)
      this.fnByAddr.set(a, name)
      a += 16
    }
    this.regions.push({ id: 0, kind: 'code', base: CODE_BASE, size: a - CODE_BASE + 16, alive: true, label: 'code' })
  }

  // ---- types / layout
  sizeOf(t: CType) { return sizeOfStatic(t, this.p.structs) }
  alignOf(t: CType) { return alignStatic(t, this.p.structs) }
  fields(name: string) {
    const f = this.p.structs.get(name)
    if (!f) throw new CompileError('E_INCOMPLETE', `struct ${name} has no definition`, this.curLine)
    let off = 0
    return f.map((fl) => {
      const a = this.alignOf(fl.t)
      off = Math.ceil(off / a) * a
      const r = { name: fl.name, t: fl.t, off }
      off += this.sizeOf(fl.t)
      return r
    })
  }
  scalars(t: CType, base = 0): { off: number; t: CType }[] {
    if (t.k === 'arr') {
      const out: { off: number; t: CType }[] = []
      const es = this.sizeOf(t.of)
      for (let i = 0; i < t.n; i++) out.push(...this.scalars(t.of, base + i * es))
      return out
    }
    if (t.k === 'struct') {
      const out: { off: number; t: CType }[] = []
      for (const f of this.fields(t.name)) out.push(...this.scalars(t.c ? { ...f.t, c: true } : f.t, base + f.off))
      return out
    }
    return [{ off: base, t }]
  }

  // ---- regions & memory
  newRegion(kind: Region['kind'], size: number, align: number, label: string, frameId?: number): Region {
    let base: number
    if (kind === 'stack') {
      this.stackTop = Math.floor((this.stackTop - size) / align) * align
      base = this.stackTop
      this.stackTop -= GAP
      if (this.stackTop < 0x10000000) throw new RuntimeErr('E_STACK_OVERFLOW', 'stack overflow — too many nested function calls (is the recursion missing a base case?)', this.curLine)
    } else if (kind === 'heap') {
      base = Math.ceil(this.heapTop / 8) * 8
      this.heapTop = base + size + GAP
    } else if (kind === 'global') {
      base = Math.ceil(this.globalTop / align) * align
      this.globalTop = base + size + 8
    } else {
      base = this.strTop
      this.strTop += size + 4
    }
    const r: Region = { id: this.regionSeq++, kind, base, size, alive: true, label, frameId }
    this.regions.push(r)
    return r
  }
  deadStack = 0
  pruneDead() {
    const dead = this.regions.filter((r) => r.kind === 'stack' && !r.alive)
    if (dead.length > 600) {
      const drop = new Set(dead.slice(0, dead.length - 300))
      this.regions = this.regions.filter((r) => !drop.has(r))
      for (const r of drop) for (let a = r.base; a < r.base + r.size; a++) this.cells.delete(a)
    }
  }
  regionAt(addr: number): Region | undefined {
    for (let i = this.regions.length - 1; i >= 0; i--) {
      const r = this.regions[i]
      if (addr >= r.base && addr < r.base + Math.max(1, r.size)) return r
    }
    return undefined
  }
  check(addr: number, size: number, write: boolean, what = 'memory'): Region {
    const line = this.curLine
    if (addr === 0) throw new RuntimeErr('E_NULL_DEREF', `Segmentation fault: dereferencing a NULL pointer (${what})`, line)
    if (addr === GARBAGE_PTR || addr === (GARBAGE_INT >>> 0)) throw new RuntimeErr('E_UNINIT_PTR', `Segmentation fault: the pointer was never initialized, so it holds a garbage address (${what})`, line)
    const r = this.regionAt(addr)
    if (!r || addr + size > r.base + r.size) {
      throw new RuntimeErr('E_OUT_OF_BOUNDS', `Invalid memory access at ${hex(addr)} — outside of any valid variable or block (out of bounds?)`, line)
    }
    if (r.kind === 'code') throw new RuntimeErr('E_INVALID', 'tried to read or write through a function address', line)
    if (!r.alive) {
      if (r.kind === 'heap') throw new RuntimeErr('E_USE_AFTER_FREE', `use after free: ${hex(addr)} belongs to a heap block that was already released with free()`, line)
      throw new RuntimeErr('E_DANGLING', `dangling pointer: ${hex(addr)} belonged to '${r.label}' in a function that has already returned`, line)
    }
    if (write && r.kind === 'str') throw new RuntimeErr('E_STR_LITERAL', 'string literals are read-only — copy the text into a char array before changing it', line)
    return r
  }
  readScalar(addr: number, t: CType, label?: string): number {
    this.check(addr, this.sizeOf(t), false, label)
    const c = this.cells.get(addr)
    if (!c || c.v === undefined) {
      if (!this.warnedUninit.has(addr)) {
        this.warnedUninit.add(addr)
        this.res.warnings.push({ code: 'W_UNINIT_READ', msg: `'${label ?? this.labelOf(addr)}' is used before it was given a value (its contents are garbage)`, line: this.curLine, severity: 'warning' })
      }
      if (t.k === 'ptr') return GARBAGE_PTR
      if (t.k === 'char') return -52
      return GARBAGE_INT
    }
    return c.v
  }
  writeScalar(addr: number, t: CType, v: number) {
    const r = this.check(addr, this.sizeOf(t), true)
    this.cells.set(addr, { t: { ...t, c: undefined }, v })
    return r
  }
  initCells(addr: number, t: CType, zero: boolean) {
    for (const s of this.scalars(t, addr)) this.cells.set(s.off, { t: s.t, v: zero ? 0 : undefined })
  }

  // ---- variables
  get frame() { return this.frames[this.frames.length - 1] }
  lookup(name: string): Binding | undefined {
    const f = this.frame
    if (f) for (let i = f.scopes.length - 1; i >= 0; i--) { const b = f.scopes[i].get(name); if (b) return b }
    return this.globalScope.get(name)
  }
  declare(it: DeclItem, isGlobal: boolean) {
    let t = it.t
    if (t.k === 'arr' && t.n < 0) {
      if (it.init?.k === 'init') t = { ...t, n: it.init.items.length }
      else if (it.init?.k === 'str') t = { ...t, n: it.init.v.length + 1 }
      else throw new CompileError('E_ARRAY_SIZE', `array size missing in '${it.name}'`, it.line)
    }
    if (t.k === 'void') throw new CompileError('E_VOID_VAR', `variable '${it.name}' declared void`, it.line)
    const size = this.sizeOf(t)
    const f = this.frame
    if (!isGlobal && it.isStatic) {
      const key = `${f.fn.name}::${it.name}::${it.line}`
      let b = this.statics.get(key)
      if (!b) {
        const r = this.newRegion('global', size, this.alignOf(t), `${it.name} (static in ${f.fn.name})`)
        b = { name: it.name, t, addr: r.base, region: r }
        this.initCells(r.base, t, true)
        if (it.init) this.initialize(b, it.init)
        this.statics.set(key, b)
        this.events.push(`Created static variable ${it.name} once; it keeps its value between calls`)
      }
      f.scopes[f.scopes.length - 1].set(it.name, b)
      f.order.push(b)
      return
    }
    const r = isGlobal ? this.newRegion('global', size, this.alignOf(t), it.name) : this.newRegion('stack', size, this.alignOf(t), it.name, f.id)
    r.owner = isGlobal ? 'global' : f.fn.name
    const b: Binding = { name: it.name, t, addr: r.base, region: r }
    this.initCells(r.base, t, isGlobal)
    if (isGlobal) { this.globalScope.set(it.name, b); this.globalOrder.push(b) } else {
      const sc = f.scopes[f.scopes.length - 1]
      if (sc.has(it.name)) throw new CompileError('E_REDECLARED', `redeclaration of '${it.name}' in the same block`, it.line)
      sc.set(it.name, b)
      f.order.push(b)
    }
    if (it.init) {
      this.initialize(b, it.init)
      this.events.push(`Declared ${typeStr(t, it.name)} = ${this.shortVal(b.addr, t)}`)
    } else {
      this.events.push(`Declared ${typeStr(t, it.name)}${isGlobal ? ' (globals start at 0)' : ' — no value yet (garbage)'}`)
    }
  }
  initialize(b: Binding, init: Expr) {
    const t = b.t
    if (init.k === 'init') { this.initList(b.addr, t, init); return }
    if (t.k === 'arr' && init.k === 'str' && (t.of.k === 'char')) {
      const s = init.v
      if (s.length + 1 > t.n && s.length > t.n) throw new CompileError('E_INIT', `string "${s}" is too long for char ${b.name}[${t.n}]`, init.line)
      for (let i = 0; i < t.n; i++) this.writeScalar(b.addr + i, t.of, i < s.length ? s.charCodeAt(i) : 0)
      return
    }
    if (t.k === 'arr') throw new CompileError('E_INIT', `arrays must be initialized with { ... }`, init.line)
    this.withAllocTarget(t, () => this.initStore({ addr: b.addr, t, isConst: false, name: b.name }, init))
  }
  /** Runs f with the pointee of t as the allocation target (so malloc can tell char buffers from element arrays). */
  withAllocTarget<R>(t: CType, f: () => R): R {
    const prev = this.allocTarget
    this.allocTarget = t.k === 'ptr' ? t.to : undefined
    try { return f() } finally { this.allocTarget = prev }
  }
  initList(addr: number, t: CType, init: Expr & { k: 'init' }) {
    if (t.k === 'arr') {
      const es = this.sizeOf(t.of)
      if (init.items.length > t.n) throw new CompileError('E_INIT', `too many values in the initializer (array holds ${t.n})`, init.line)
      for (let i = 0; i < t.n; i++) {
        const it = init.items[i]
        const a = addr + i * es
        if (!it) { this.zero(a, t.of); continue }
        if (it.e.k === 'init') this.initList(a, t.of, it.e)
        else if (t.of.k === 'struct' || t.of.k === 'arr') throw new CompileError('E_INIT', 'nested values need their own { }', it.e.line)
        else this.initStore({ addr: a, t: t.of, isConst: false }, it.e)
      }
      return
    }
    if (t.k === 'struct') {
      const fs = this.fields(t.name)
      let idx = 0
      const done = new Set<string>()
      for (const it of init.items) {
        let f = it.field ? fs.find((x) => x.name === it.field) : fs[idx]
        if (!f) throw new CompileError('E_INIT', it.field ? `struct ${t.name} has no member '${it.field}'` : 'too many values in the struct initializer', init.line)
        idx = fs.indexOf(f) + 1
        done.add(f.name)
        if (it.e.k === 'init') this.initList(addr + f.off, f.t, it.e)
        else if (f.t.k === 'arr' && it.e.k === 'str') {
          for (let i = 0; i < f.t.n; i++) this.writeScalar(addr + f.off + i, { k: 'char' }, i < it.e.v.length ? it.e.v.charCodeAt(i) : 0)
        } else this.initStore({ addr: addr + f.off, t: f.t, isConst: false }, it.e)
      }
      for (const f of fs) if (!done.has(f.name)) this.zero(addr + f.off, f.t)
      return
    }
    if (init.items.length) this.initStore({ addr, t, isConst: false }, init.items[0].e)
  }
  quiet = false
  initStore(l: LV, e: Expr) {
    const v = this.rv(e)
    this.quiet = true
    try { this.storeRaw(l, v, e) } finally { this.quiet = false }
  }
  zero(addr: number, t: CType) { for (const s of this.scalars(t, addr)) this.writeScalar(s.off, s.t, 0) }

  // ---- labels for narration and arrows
  labelOf(addr: number): string {
    const r = this.regionAt(addr)
    if (!r) return hex(addr)
    if (r.kind === 'heap') {
      const idx = r.elem ? Math.floor((addr - r.base) / Math.max(1, this.sizeOf(r.elem))) : addr - r.base
      return `heap block #${r.label}[${idx}]`
    }
    if (r.kind === 'str') return 'a string literal'
    if (r.kind === 'code') return this.fnByAddr.get(addr) ?? 'code'
    const b = this.findBindingByRegion(r)
    if (!b) return r.label
    return b.name + this.pathIn(b.t, addr - b.addr)
  }
  findBindingByRegion(r: Region): Binding | undefined {
    for (const f of this.frames) for (const b of f.order) if (b.region === r) return b
    for (const b of this.globalOrder) if (b.region === r) return b
    for (const b of this.statics.values()) if (b.region === r) return b
    return undefined
  }
  pathIn(t: CType, off: number): string {
    if (off === 0 && t.k !== 'arr' && t.k !== 'struct') return ''
    if (t.k === 'arr') {
      const es = this.sizeOf(t.of)
      const i = Math.floor(off / es)
      return `[${i}]` + this.pathIn(t.of, off - i * es)
    }
    if (t.k === 'struct') {
      const fs = this.fields(t.name)
      for (let k = fs.length - 1; k >= 0; k--) if (off >= fs[k].off) return '.' + fs[k].name + this.pathIn(fs[k].t, off - fs[k].off)
    }
    return off ? `+${off}` : ''
  }
  shortVal(addr: number, t: CType): string {
    const c = this.cells.get(addr)
    if (t.k === 'arr') return t.of.k === 'char' ? `"${this.readCStr(addr, t.n)}"` : '{…}'
    if (t.k === 'struct') return '{…}'
    if (!c || c.v === undefined) return '?'
    if (t.k === 'ptr') return this.ptrText(c.v)
    return fmtNum(t, c.v)
  }
  /** Address-free representation of a value, so student and reference runs can be compared. */
  repr(t: CType, v: Val): string {
    if (t.k === 'ptr') return this.ptrRepr(v.v)
    if (t.k === 'struct') return v.sv ? `{${v.sv.join(',')}}` : '{…}'
    return fmtNum(t, v.v)
  }
  ptrRepr(v: number) {
    if (v === 0) return 'NULL'
    if (v === GARBAGE_PTR) return '?'
    const fn = this.fnByAddr.get(v)
    if (fn) return `&${fn}`
    return `&${this.labelOf(v)}`
  }
  ptrText(v: number) {
    if (v === 0) return 'NULL'
    if (v === GARBAGE_PTR) return '? (garbage)'
    const fn = this.fnByAddr.get(v)
    if (fn) return `&${fn}`
    return `${hex(v)} (&${this.labelOf(v)})`
  }
  readCStr(addr: number, max: number): string {
    let s = ''
    for (let i = 0; i < max; i++) {
      const c = this.cells.get(addr + i)
      if (!c || c.v === undefined) { s += '?'; continue }
      if (c.v === 0) break
      s += String.fromCharCode(c.v & 0xff)
    }
    return s
  }

  // ---- execution entry
  run() {
    const res = this.res
    try {
      // globals live in a pseudo frame-less scope
      for (const g of this.p.globals) {
        this.curLine = g.line
        this.declare(g, true)
      }
      this.events = []
      const main = this.p.funcs.get('main')!
      const rv = this.callUser(main, [], main.line)
      res.exitCode = rv?.v ?? 0
      // leaks
      const leaked = this.regions.filter((r) => r.kind === 'heap' && r.alive)
      if (leaked.length) {
        res.leaks = leaked.reduce((a, r) => a + r.size, 0)
        res.warnings.push({ code: 'W_LEAK', msg: `memory leak: ${leaked.length} heap block(s), ${res.leaks} bytes, were never released with free()`, line: this.p.funcs.get('main')!.body!.endLine, severity: 'warning' })
      }
      this.snap('end', this.p.funcs.get('main')!.body!.endLine, ['Program finished' + (leaked.length ? ` — ${leaked.length} heap block(s) were never freed (leak)` : '')], { leaks: leaked.length })
      res.ok = true
    } catch (e) {
      if (e instanceof RuntimeErr) {
        res.runtimeError = { code: e.code, msg: e.message, line: e.line, severity: 'runtime' }
        if (e.code === 'E_STEP_LIMIT') res.timedOut = true
        if (!(e as RuntimeErr & { snapped?: boolean }).snapped) {
          this.events.push('Error: ' + e.message)
          this.snap('error', e.line, undefined, { error: e.message })
        }
      } else if (e instanceof CompileError) {
        res.compileErrors.push({ code: e.code, msg: e.message, line: e.line, severity: 'error' })
        res.snapshots = []
        res.output = ''
        res.trace = []
        return
      } else if (e instanceof ExitSig) {
        res.ok = true
        res.exitCode = e.code
      } else throw e
    }
    res.output = this.out
  }

  /** Console output, capped at OUTPUT_LIMIT characters (D9). */
  write(s: string, line: number) {
    if (this.out.length + s.length > OUTPUT_LIMIT) {
      this.out += s.slice(0, OUTPUT_LIMIT - this.out.length)
      throw new RuntimeErr('E_OUTPUT_LIMIT', `output limit reached — the program printed more than ${OUTPUT_LIMIT.toLocaleString('en-US')} characters, so it was stopped. Check for a loop that prints more than it should.`, line)
    }
    this.out += s
  }

  tick() {
    if (++this.steps > this.maxSteps) throw new RuntimeErr('E_STEP_LIMIT', 'execution limit reached — the program may contain an infinite loop', this.curLine)
  }

  /** `start`: variable values when the statement began (its "before"); otherwise the values the previous step left. */
  snap(kind: Snapshot['kind'], line: number, extra?: string[], ctx: Partial<StepFacts> = {}, start?: Map<Binding, string>) {
    const narration = extra ? [...this.events, ...extra] : this.events
    this.events = []
    if (!this.record) return
    if (this.res.snapshots.length >= this.maxSnaps) { this.res.truncated = true; return }
    const disp = new Map<number, string>()
    const changed = (addr: number, d: string) => { disp.set(addr, d); const p = this.prevDisplay.get(addr); return p !== undefined && p !== d || (p === undefined && this.res.snapshots.length > 0) }
    const view = (b: { name: string; t: CType; addr: number; isParam?: boolean }): VarView => this.viewOf(b.name, b.t, b.addr, changed, b.isParam)
    const frames: FrameView[] = this.frames.map((f) => ({ id: f.id, fn: f.fn.name, line: f.line, vars: f.order.map(view), retVal: f.retVal }))
    const globals = [...this.globalOrder.map(view), ...[...this.statics.values()].map((b) => ({ ...view(b), name: `${b.name} (static)` }))]
    const heap: HeapView[] = this.regions
      .filter((r) => r.kind === 'heap')
      .map((r) => {
        const et = r.elem ?? { k: 'char' as const }
        const es = Math.max(1, this.sizeOf(et))
        const n = Math.max(1, Math.floor(r.size / es))
        const cells: VarView[] = []
        for (let i = 0; i < Math.min(n, 24); i++) cells.push(this.viewOf(`[${i}]`, et, r.base + i * es, changed))
        return { addr: r.base, size: r.size, alive: r.alive, label: `#${r.label}`, elemType: r.elem ? typeStr(r.elem) : undefined, cells }
      })
    this.prevDisplay = new Map([...this.prevDisplay, ...disp])
    let explain: StepExplanation | undefined
    try { explain = explainStep(this.stepFacts(kind, ctx, start ?? this.beforeVals)) } catch { explain = undefined } // an explanation never stops a run
    this.beforeVals = this.captureVals()
    this.res.snapshots.push({ step: this.res.snapshots.length, line, fn: this.frame?.fn.name ?? 'main', narration, frames, globals, heap, out: this.out, kind, explain })
  }

  // ---- facts for the step explanation (src/engine/c/explain.ts)
  stepFacts(kind: Snapshot['kind'], ctx: Partial<StepFacts>, before: Map<Binding, string>): StepFacts {
    const trace = this.res.trace.slice(this.traceMark)
    this.traceMark = this.res.trace.length
    const fr = this.frames.length ? this.frame : undefined
    const ret = [...trace].reverse().find((t) => t.k === 'ret' && t.depth === this.frames.length + 1)
    return {
      kind,
      fn: fr?.fn.name ?? 'main',
      caller: this.frames.length > 1 ? this.frames[this.frames.length - 2].fn.name : undefined,
      before: (name, owner) => { const b = this.bindingOf(name, owner); return b ? before.get(b) : undefined },
      after: (name) => this.varInfo(name),
      visible: [...new Set([...(fr ? fr.scopes.flatMap((sc) => [...sc.keys()]) : []), ...this.globalScope.keys()])],
      writes: trace.flatMap((t) => (t.k === 'write' ? [{ target: t.target, value: t.value, owner: t.owner }] : [])),
      printed: trace.flatMap((t) => (t.k === 'out' ? [t.text] : [])).join(''),
      heap: trace.flatMap((t) => (t.k === 'heap' ? [{ op: t.op, size: t.size, block: t.block }] : [])),
      inputs: trace.flatMap((t) => (t.k === 'input' ? [{ target: t.target, value: t.value }] : [])),
      returned: ret?.k === 'ret' ? { fn: ret.fn, value: ret.value } : undefined,
      params: kind === 'enter' && fr ? fr.order.filter((b) => b.isParam).map((b) => { const v = this.varInfo(b.name)!; return { name: b.name, value: v.value, isPtr: v.isPtr, pointsTo: v.pointsTo } }) : undefined,
      src: (e) => this.src(e),
      ...ctx,
    }
  }
  /** A variable by name: in the running function, or in the newest frame of `owner` (a write into the caller's variable). */
  bindingOf(name: string, owner?: string): Binding | undefined {
    if (owner && owner !== this.frame?.fn.name) {
      for (let i = this.frames.length - 1; i >= 0; i--) if (this.frames[i].fn.name === owner) for (const sc of this.frames[i].scopes) { const b = sc.get(name); if (b) return b }
    }
    return this.frames.length ? this.lookup(name) : this.globalScope.get(name)
  }
  captureVals(): Map<Binding, string> {
    const m = new Map<Binding, string>()
    for (const f of this.frames) for (const b of f.order) m.set(b, this.shortVal(b.addr, b.t))
    for (const b of this.globalOrder) m.set(b, this.shortVal(b.addr, b.t))
    return m
  }
  varInfo(name: string): VarInfo | undefined {
    const b = this.bindingOf(name)
    if (!b) return undefined
    const t = b.t
    const c = this.cells.get(b.addr)
    const isPtr = t.k === 'ptr'
    let pointsTo: string | undefined
    if (isPtr && c?.v !== undefined && c.v !== 0 && c.v !== GARBAGE_PTR) {
      const r = this.regionAt(c.v)
      if (r && r.alive) pointsTo = this.fnByAddr.get(c.v) ?? this.labelOf(c.v)
    }
    const elem = t.k === 'ptr' ? t.to : t.k === 'arr' ? t.of : undefined
    const sized = elem && elem.k !== 'void' && elem.k !== 'fn'
    return {
      type: typeStr(t), size: this.sizeOf(t), where: b.region.kind === 'stack' ? 'stack' : 'global', value: this.shortVal(b.addr, t),
      isPtr, isArr: t.k === 'arr', isStruct: t.k === 'struct', pointsTo,
      elemSize: sized ? this.sizeOf(elem) : undefined, elemType: elem ? typeStr(elem) : undefined, arrLen: t.k === 'arr' ? t.n : undefined,
    }
  }

  viewOf(name: string, t: CType, addr: number, changed: (a: number, d: string) => boolean, isParam?: boolean): VarView {
    const ts = typeStr(t)
    if (t.k === 'arr') {
      const es = this.sizeOf(t.of)
      const children: VarView[] = []
      for (let i = 0; i < Math.min(t.n, 32); i++) children.push(this.viewOf(`[${i}]`, t.of, addr + i * es, changed))
      const v: VarView = { name, addr, type: ts, kind: 'arr', display: '', children, isParam }
      if (t.of.k === 'char') v.str = this.readCStr(addr, t.n)
      return v
    }
    if (t.k === 'struct') {
      const children = this.fields(t.name).map((f) => this.viewOf('.' + f.name, f.t, addr + f.off, changed))
      return { name, addr, type: ts, kind: 'struct', display: '', children, isParam }
    }
    const c = this.cells.get(addr)
    const uninit = !c || c.v === undefined
    if (t.k === 'ptr') {
      if (t.to.k === 'fn') {
        const fn = uninit ? undefined : this.fnByAddr.get(c!.v!)
        const d = uninit ? '?' : c!.v === 0 ? 'NULL' : fn ? `&${fn}` : hex(c!.v!)
        return { name, addr, type: ts, kind: 'fnptr', display: d, uninit, changed: changed(addr, d), isParam, ptrState: uninit ? 'uninit' : c!.v === 0 ? 'null' : 'ok' }
      }
      if (uninit) return { name, addr, type: ts, kind: 'ptr', display: '?', uninit, ptrState: 'uninit', changed: changed(addr, '?'), isParam }
      const pv = c!.v!
      let state: VarView['ptrState'] = 'ok'
      let label = ''
      if (pv === 0) state = 'null'
      else {
        const r = this.regionAt(pv)
        if (!r) state = 'invalid'
        else if (!r.alive) state = r.kind === 'heap' ? 'freed' : 'dangling'
        label = r ? this.labelOf(pv) : ''
      }
      const d = pv === 0 ? 'NULL' : hex(pv)
      return { name, addr, type: ts, kind: 'ptr', display: d, ptr: pv, ptrLabel: label, ptrState: state, changed: changed(addr, d), isParam }
    }
    const d = uninit ? '?' : fmtNum(t, c!.v!)
    return { name, addr, type: ts, kind: 'scalar', display: d, uninit, changed: changed(addr, d), isParam }
  }

  // ---- statements
  exec(s: Stmt): void {
    this.tick()
    this.curLine = s.line
    const f = this.frame
    f.line = s.line
    switch (s.k) {
      case 'block': {
        f.scopes.push(new Map())
        try {
          for (const x of s.body) this.exec(x)
        } finally {
          this.popScope()
        }
        return
      }
      case 'decl': {
        const start = this.record && this.res.snapshots.length < this.maxSnaps ? this.captureVals() : undefined
        for (const it of s.items) { this.curLine = it.line; this.declare(it, false) }
        this.snap('stmt', s.line, undefined, { stmt: s }, start)
        return
      }
      case 'expr': {
        const start = this.record && this.res.snapshots.length < this.maxSnaps ? this.captureVals() : undefined
        this.rvAny(s.e)
        this.snap('stmt', s.line, undefined, { stmt: s }, start)
        return
      }
      case 'empty': return
      case 'if': {
        const c = this.truth(s.c)
        this.events.push(`Condition (${this.src(s.c)}) is ${c ? 'true' : 'false'}${c ? '' : s.b ? ', so the else branch runs' : ', so the block is skipped'}`)
        this.snap('cond', s.line, undefined, { stmt: s, cond: c })
        if (c) this.exec(s.a)
        else if (s.b) this.exec(s.b)
        return
      }
      case 'while': {
        let pass = 0
        for (;;) {
          this.curLine = s.line
          const c = this.truth(s.c)
          this.events.push(`Loop condition (${this.src(s.c)}) is ${c}`)
          this.snap('cond', s.line, undefined, { stmt: s, cond: c, pass: ++pass })
          if (!c) break
          try { this.exec(s.body) } catch (e) { if (e instanceof BreakSig) break; if (!(e instanceof ContSig)) throw e }
        }
        return
      }
      case 'dowhile': {
        let pass = 0
        for (;;) {
          try { this.exec(s.body) } catch (e) { if (e instanceof BreakSig) break; if (!(e instanceof ContSig)) throw e }
          this.curLine = s.line
          const c = this.truth(s.c)
          this.events.push(`Loop condition (${this.src(s.c)}) is ${c}`)
          this.snap('cond', s.line, undefined, { stmt: s, cond: c, pass: ++pass })
          if (!c) break
        }
        return
      }
      case 'for': {
        f.scopes.push(new Map())
        try {
          if (s.init) {
            if (s.init.k === 'decl') for (const it of s.init.items) this.declare(it, false)
            else if (s.init.k === 'expr') this.rvAny(s.init.e)
          }
          let pass = 0
          for (;;) {
            this.curLine = s.line
            this.tick()
            const c = s.c ? this.truth(s.c) : true
            if (s.c) this.events.push(`Loop condition (${this.src(s.c)}) is ${c}`)
            this.snap('cond', s.line, undefined, { stmt: s, cond: c, pass: ++pass })
            if (!c) break
            try { this.exec(s.body) } catch (e) { if (e instanceof BreakSig) break; if (!(e instanceof ContSig)) throw e }
            this.curLine = s.line
            if (s.step) this.rvAny(s.step)
          }
        } finally {
          this.popScope()
        }
        return
      }
      case 'ret': {
        const fn = f.fn
        let v: Val | undefined
        if (s.e) {
          if (fn.ret.k === 'void') throw new CompileError('E_RETURN_VOID', `'return' with a value in void function '${fn.name}'`, s.line)
          const raw = this.rv(s.e)
          v = this.convertFor(fn.ret, raw, s.e, 'return')
          if (fn.ret.k === 'ptr' && v.v) {
            const r = this.regionAt(v.v)
            if (r && r.kind === 'stack' && r.frameId === f.id) {
              this.res.warnings.push({ code: 'W_RETURN_LOCAL_ADDR', msg: `function '${fn.name}' returns the address of local variable '${r.label}', which stops existing when the function returns`, line: s.line, severity: 'warning' })
            }
          }
          f.retVal = fn.ret.k === 'struct' ? '{…}' : fn.ret.k === 'ptr' ? this.ptrText(v.v) : fmtNum(fn.ret, v.v)
          this.events.push(`${fn.name} returns ${f.retVal} to its caller`)
        } else {
          if (fn.ret.k !== 'void' && fn.name !== 'main') {
            this.res.warnings.push({ code: 'W_NO_RETURN_VALUE', msg: `'return' with no value in function '${fn.name}' that must return ${typeStr(fn.ret)}`, line: s.line, severity: 'warning' })
          }
          this.events.push(`${fn.name} returns (no value)`)
        }
        this.snap('return', s.line, undefined, { stmt: s, retVal: f.retVal })
        throw new ReturnSig(v)
      }
      case 'break': throw new BreakSig()
      case 'cont': throw new ContSig()
      case 'switch': {
        const v = this.rv(s.e).v
        if (s.body.k !== 'block') { this.exec(s.body); return }
        const body = s.body.body
        let start = body.findIndex((x) => x.k === 'case' && this.rv(x.v).v === v)
        if (start < 0) start = body.findIndex((x) => x.k === 'default')
        this.events.push(`switch (${this.src(s.e)}) = ${v}: ${start < 0 ? 'no matching case' : 'jumps to the matching case'}`)
        this.snap('cond', s.line, undefined, { stmt: s, switchVal: String(v), switchMatch: start < 0 ? 'none' : body[start].k === 'default' ? 'default' : 'case' })
        if (start < 0) return
        f.scopes.push(new Map())
        try {
          for (let k = start; k < body.length; k++) if (body[k].k !== 'case' && body[k].k !== 'default') this.exec(body[k])
        } catch (e) {
          if (!(e instanceof BreakSig)) throw e
        } finally {
          this.popScope()
        }
        return
      }
      case 'case': case 'default': return
    }
  }
  popScope() {
    const f = this.frame
    if (!f || !f.scopes.length) return
    const sc = f.scopes.pop()!
    for (const b of sc.values()) {
      if (b.region.kind === 'stack') b.region.alive = false
      const i = f.order.indexOf(b)
      if (i >= 0) f.order.splice(i, 1)
    }
  }
  src(e: Expr): string {
    const l = this.p.lines[e.line - 1] ?? ''
    return exprText(e) || l.trim()
  }
  truth(e: Expr) { const v = this.rv(e); this.noVoid(v, e); return v.v !== 0 }

  // ---- calls
  callUser(fd: FuncDecl, args: Val[], line: number, argExprs: Expr[] = [], viaPointer = false): Val | undefined {
    // a called function starts without the caller's allocation target (its own declarations set their own)
    const saved = this.allocTarget
    this.allocTarget = undefined
    try { return this.callUserFrame(fd, args, line, argExprs, viaPointer) } finally { this.allocTarget = saved }
  }
  callUserFrame(fd: FuncDecl, args: Val[], line: number, argExprs: Expr[], viaPointer: boolean): Val | undefined {
    if (!fd.body) throw new CompileError('E_NO_DEFINITION', `undefined reference to '${fd.name}' — it has a prototype but no definition (body)`, line)
    if (args.length !== fd.params.length) {
      throw new CompileError('E_ARG_COUNT', `too ${args.length < fd.params.length ? 'few' : 'many'} arguments to function '${fd.name}' (expected ${fd.params.length}, got ${args.length})`, line)
    }
    if (this.frames.length > 180) throw new RuntimeErr('E_STACK_OVERFLOW', `stack overflow: '${fd.name}' kept calling itself without stopping (check the base case)`, line)
    const conv = fd.params.map((p, i) => this.convertFor(p.t, args[i], argExprs[i], 'arg', i + 1, fd.name))
    const f: Frame = { id: this.frameSeq++, fn: fd, scopes: [new Map()], order: [], line: fd.line }
    this.frames.push(f)
    const parts: string[] = []
    fd.params.forEach((p, i) => {
      const name = p.name ?? `arg${i + 1}`
      const r = this.newRegion('stack', this.sizeOf(p.t), this.alignOf(p.t), name, f.id)
      r.owner = fd.name
      const b: Binding = { name, t: p.t, addr: r.base, region: r, isParam: true }
      f.scopes[0].set(name, b)
      f.order.push(b)
      this.initCells(r.base, p.t, false)
      const v = conv[i]
      if (p.t.k === 'struct') this.writeStruct(r.base, p.t, v.sv!)
      else this.writeScalar(r.base, p.t, v.v)
      parts.push(`${name} = ${p.t.k === 'ptr' ? this.ptrText(v.v) : p.t.k === 'struct' ? 'a copy of the struct' : fmtNum(p.t, v.v)}`)
    })
    this.curLine = fd.line
    this.events.push(
      fd.name === 'main'
        ? 'Program starts in main'
        : `Called ${fd.name}: a new stack frame is created${parts.length ? '. Parameters receive copies: ' + parts.join(', ') : ''}`,
    )
    this.ev({ k: 'call', fn: fd.name, depth: this.frames.length, line, args: fd.params.map((p, i) => this.repr(p.t, conv[i])), viaPointer })
    this.snap('enter', fd.line)
    let ret: Val | undefined
    try {
      this.exec(fd.body)
      if (fd.ret.k !== 'void' && fd.name !== 'main') {
        this.res.warnings.push({ code: 'W_NO_RETURN', msg: `control reaches the end of non-void function '${fd.name}' without a return statement`, line: fd.body.endLine, severity: 'warning' })
        ret = { t: fd.ret, v: GARBAGE_INT, sv: fd.ret.k === 'struct' ? this.scalars(fd.ret).map(() => GARBAGE_INT) : undefined }
      }
    } catch (e) {
      if (e instanceof ReturnSig) ret = e.val
      else {
        if (e instanceof RuntimeErr && !(e as RuntimeErr & { snapped?: boolean }).snapped) {
          ;(e as RuntimeErr & { snapped?: boolean }).snapped = true
          this.events.push('Error: ' + e.message)
          this.snap('error', e.line, undefined, { error: e.message })
        }
        this.frames.pop()
        throw e
      }
    }
    this.ev({ k: 'ret', fn: fd.name, depth: this.frames.length, line: this.curLine, value: ret && fd.ret.k !== 'void' ? this.repr(fd.ret, ret) : undefined })
    // pop frame
    for (const sc of f.scopes) for (const b of sc.values()) if (b.region.kind === 'stack') b.region.alive = false
    for (const r of this.regions) if (r.frameId === f.id) r.alive = false
    this.frames.pop()
    this.pruneDead()
    if (this.frames.length) this.curLine = this.frame.line
    if (fd.ret.k === 'void') return { t: { k: 'void' }, v: 0 }
    return ret ?? { t: fd.ret, v: 0 }
  }

  convertFor(t: CType, v: Val, e: Expr | undefined, ctx: 'arg' | 'return' | 'assign', argNo = 0, fname = ''): Val {
    this.noVoid(v, e)
    const where = ctx === 'arg' ? `passing argument ${argNo} of '${fname}'` : ctx === 'return' ? 'returning' : 'assignment'
    const line = e?.line ?? this.curLine
    if (t.k === 'ptr') {
      if (isArith(v.t)) {
        if (v.lit && v.v === 0) return { t, v: 0 }
        if (t.to.k === 'fn') throw new CompileError('E_FNPTR_CALLED', `${where}: a function pointer is expected, but an int value was given — pass the function's name without ( ), e.g. ${e && e.k === 'call' && e.f.k === 'id' ? e.f.name : 'square'} instead of ${e ? exprText(e) : 'square(x)'}`, line)
        const code = ctx === 'arg' ? 'E_ARG_NOT_ADDRESS' : 'E_INT_TO_PTR'
        const hint = ctx === 'arg' ? ` — the parameter expects an address. Did you mean &${e && e.k === 'id' ? e.name : 'variable'}?` : ' — a pointer must hold an address. To change the value it points to, use *pointer = value.'
        throw new CompileError(code, `${where} makes pointer from integer: ${typeStr(t)} expected, but ${typeStr(v.t)} given${hint}`, line)
      }
      if (v.t.k === 'struct') throw new CompileError('E_TYPE', `${where}: expected ${typeStr(t)} but a struct value was given — did you mean &${e && e.k === 'id' ? e.name : 'struct'}?`, line)
      if (v.t.k === 'ptr' && t.to.k !== 'void' && v.t.to.k !== 'void') {
        const a = t.to, b = v.t.to
        const lvl = (x: CType): number => (x.k === 'ptr' ? 1 + lvl(x.to) : 0)
        if (lvl(a) !== lvl(b)) {
          throw new CompileError('E_PTR_LEVEL', `${where}: incompatible pointer types — ${typeStr(t)} expected, but ${typeStr(v.t)} given (check the number of * and &)`, line)
        }
        if (b.c && !a.c && ctx !== 'return') {
          this.res.warnings.push({ code: 'W_DISCARD_CONST', msg: `${where} discards the 'const' qualifier (${typeStr(v.t)} → ${typeStr(t)})`, line, severity: 'warning' })
        }
      }
      return { t, v: v.v }
    }
    if (t.k === 'struct') {
      if (v.t.k !== 'struct') throw new CompileError('E_TYPE', `${where}: expected struct ${t.name} but ${typeStr(v.t)} given${v.t.k === 'ptr' ? ' — did you mean *' + (e && e.k === 'id' ? e.name : 'ptr') + '?' : ''}`, line)
      return v
    }
    if (isArith(t)) {
      if (v.t.k === 'ptr') {
        const code = ctx === 'arg' ? 'E_ARG_IS_ADDRESS' : 'E_PTR_TO_INT'
        throw new CompileError(code, `${where} makes integer from pointer: ${typeStr(t)} expected, but ${typeStr(v.t)} given${ctx === 'arg' ? ' — remove the & to pass the value, or dereference with *' : ' — use *pointer to get the value it points to'}`, line)
      }
      if (v.t.k === 'struct') throw new CompileError('E_TYPE', `${where}: a struct cannot be used as ${typeStr(t)}`, line)
      return { t, v: this.conv(t, v) }
    }
    return v
  }
  conv(t: CType, v: Val): number {
    const x = v.v
    switch (t.k) {
      case 'int': return Math.trunc(x) | 0
      case 'char': return ((Math.trunc(x) & 0xff) << 24) >> 24
      case 'bool': return x ? 1 : 0
      case 'long': return Math.trunc(x)
      case 'float': return Math.fround(x)
      case 'double': return x
    }
    return x
  }
  noVoid(v: Val, e?: Expr) {
    if (v.t.k === 'void') throw new CompileError('E_VOID_USE', `void value not ignored as it ought to be — ${e && e.k === 'call' && e.f.k === 'id' ? `'${e.f.name}' is a void function and returns nothing` : 'this expression has no value'}`, e?.line ?? this.curLine)
  }

  callBuiltin(name: string, e: Expr & { k: 'call' }): Val {
    const a = () => e.args.map((x) => this.rv(x))
    const line = e.line
    switch (name) {
      case 'printf': {
        if (!e.args.length) throw new CompileError('E_ARG_COUNT', 'printf needs a format string', line)
        const vals = a()
        const fmt = this.cstr(vals[0].v)
        const s = this.format(fmt, vals.slice(1), e)
        this.write(s, line)
        this.events.push(`Printed ${JSON.stringify(s)}`)
        this.ev({ k: 'out', text: s, line })
        return { t: { k: 'int' }, v: s.length }
      }
      case 'puts': { const s = this.cstr(a()[0].v) + '\n'; this.write(s, line); this.events.push(`Printed ${JSON.stringify(s)}`); this.ev({ k: 'out', text: s, line }); return { t: { k: 'int' }, v: 1 } }
      case 'putchar': { const c = a()[0].v; const s = String.fromCharCode(c & 0xff); this.write(s, line); this.events.push(`Printed ${JSON.stringify(s)}`); this.ev({ k: 'out', text: s, line }); return { t: { k: 'int' }, v: c } }
      case 'getchar': {
        if (this.inPos >= this.input.length) { this.events.push('getchar() reached the end of the input (EOF = -1)'); return { t: { k: 'int' }, v: -1 } }
        const c = this.input.charCodeAt(this.inPos++)
        this.events.push(`getchar() read ${JSON.stringify(String.fromCharCode(c))} from the input`)
        return { t: { k: 'int' }, v: c }
      }
      case 'scanf': return this.scanf(e)
      case 'malloc': case 'calloc': {
        const vals = a()
        const n = name === 'calloc' ? vals[0].v * vals[1].v : vals[0].v
        if (n <= 0) return { t: { k: 'ptr', to: { k: 'void' } }, v: 0 }
        if (this.heapTop + n > HEAP_LIMIT) { this.events.push(`${name}(${n}) failed and returned NULL (simulated heap is full)`); return { t: { k: 'ptr', to: { k: 'void' } }, v: 0 } }
        const r = this.newRegion('heap', n, 8, String(this.heapSeq++))
        if (name === 'calloc') for (let i = 0; i < n; i++) this.cells.set(r.base + i, { t: { k: 'char' }, v: 0 })
        this.events.push(`${name} reserved ${n} bytes on the heap at ${hex(r.base)} (block #${r.label})`)
        this.ev({ k: 'heap', op: name, size: n, block: `#${r.label}`, line })
        // bytes for a one-byte element type (char buffers: sizeof(char) is 1 by definition) need no sizeof
        const target = this.allocTarget
        if (name === 'malloc' && e.args[0] && !/sizeof/.test(exprText(e.args[0])) && !(target && target.k !== 'void' && this.sizeOf(target) === 1)) {
          this.res.warnings.push({ code: 'W_MALLOC_NO_SIZEOF', msg: `malloc(${exprText(e.args[0])}) asks for ${n} bytes. If you need ${n} elements, multiply by sizeof(type).`, line, severity: 'warning' })
        }
        return { t: { k: 'ptr', to: { k: 'void' } }, v: r.base }
      }
      case 'realloc': {
        const [pv, nv] = a()
        const n = nv.v
        const old = pv.v ? this.heapBlock(pv.v, 'realloc') : undefined
        const r = this.newRegion('heap', n, 8, String(this.heapSeq++))
        r.elem = old?.elem
        if (old) {
          for (let i = 0; i < Math.min(old.size, n); i++) { const c = this.cells.get(old.base + i); if (c) this.cells.set(r.base + i, { ...c }) }
          old.alive = false
        }
        this.events.push(`realloc moved the data into a new ${n}-byte block at ${hex(r.base)}${old ? ` and released the old block #${old.label}` : ''}`)
        this.ev({ k: 'heap', op: 'realloc', size: n, block: `#${r.label}`, line })
        return { t: { k: 'ptr', to: { k: 'void' } }, v: r.base }
      }
      case 'free': {
        const pv = a()[0].v
        if (pv === 0) { this.events.push('free(NULL) does nothing'); return { t: { k: 'void' }, v: 0 } }
        const r = this.heapBlock(pv, 'free')
        r.alive = false
        this.events.push(`Released heap block #${r.label} (${r.size} bytes) at ${hex(r.base)}. Pointers to it are now dangling.`)
        this.ev({ k: 'heap', op: 'free', size: r.size, block: `#${r.label}`, line })
        return { t: { k: 'void' }, v: 0 }
      }
      case 'strlen': return { t: { k: 'int' }, v: this.cstr(a()[0].v).length }
      case 'strcpy': case 'strncpy': {
        const vals = a()
        let s = this.cstr(vals[1].v)
        if (name === 'strncpy') s = s.slice(0, vals[2].v)
        for (let i = 0; i < s.length; i++) this.writeScalar(vals[0].v + i, { k: 'char' }, s.charCodeAt(i))
        if (name === 'strcpy' || s.length < vals[2].v) this.writeScalar(vals[0].v + s.length, { k: 'char' }, 0)
        return vals[0]
      }
      case 'strcat': {
        const vals = a()
        const d = this.cstr(vals[0].v), s = this.cstr(vals[1].v)
        for (let i = 0; i <= s.length; i++) this.writeScalar(vals[0].v + d.length + i, { k: 'char' }, i < s.length ? s.charCodeAt(i) : 0)
        return vals[0]
      }
      case 'strcmp': { const [x, y] = a(); const s1 = this.cstr(x.v), s2 = this.cstr(y.v); return { t: { k: 'int' }, v: s1 < s2 ? -1 : s1 > s2 ? 1 : 0 } }
      case 'memset': { const [d, c, n] = a(); for (let i = 0; i < n.v; i++) this.writeScalar(d.v + i, { k: 'char' }, c.v); return d }
      case 'abs': return { t: { k: 'int' }, v: Math.abs(a()[0].v) }
      case 'fabs': return { t: { k: 'double' }, v: Math.abs(a()[0].v) }
      case 'sqrt': return { t: { k: 'double' }, v: Math.sqrt(a()[0].v) }
      case 'pow': { const [x, y] = a(); return { t: { k: 'double' }, v: Math.pow(x.v, y.v) } }
      case 'toupper': { const c = a()[0].v; return { t: { k: 'int' }, v: c >= 97 && c <= 122 ? c - 32 : c } }
      case 'tolower': { const c = a()[0].v; return { t: { k: 'int' }, v: c >= 65 && c <= 90 ? c + 32 : c } }
      case 'isdigit': { const c = a()[0].v; return { t: { k: 'int' }, v: c >= 48 && c <= 57 ? 1 : 0 } }
      case 'isalpha': { const c = a()[0].v; return { t: { k: 'int' }, v: (c >= 65 && c <= 90) || (c >= 97 && c <= 122) ? 1 : 0 } }
      case 'isupper': { const c = a()[0].v; return { t: { k: 'int' }, v: c >= 65 && c <= 90 ? 1 : 0 } }
      case 'islower': { const c = a()[0].v; return { t: { k: 'int' }, v: c >= 97 && c <= 122 ? 1 : 0 } }
      case 'isspace': { const c = a()[0].v; return { t: { k: 'int' }, v: c === 32 || (c >= 9 && c <= 13) ? 1 : 0 } }
      case 'exit': throw new ExitSig(a()[0]?.v ?? 0)
    }
    throw new CompileError('E_UNDECLARED', `unknown function '${name}'`, line)
  }
  /** scanf with %d %i %u %ld %f %lf %c %s and literal text. Reads from RunOptions.stdin. */
  scanf(e: Expr & { k: 'call' }): Val {
    const line = e.line
    if (!e.args.length) throw new CompileError('E_ARG_COUNT', 'scanf needs a format string', line)
    const fmt = this.cstr(this.rv(e.args[0]).v)
    const specs = [...fmt.matchAll(/%(\*?)(\d*)(hh|h|ll|l|L)?([diufFeEgGcs%])/g)].filter((m) => m[4] !== '%' && !m[1])
    // every conversion needs an address — check them all before reading anything (like a compiler would)
    const targets = specs.map((m, i) => {
      const argE = e.args[i + 1]
      if (!argE) throw new CompileError('E_ARG_COUNT', `scanf: '%${m[4]}' has no matching argument`, line)
      const v = this.rv(argE)
      if (v.t.k !== 'ptr') {
        throw new CompileError('E_SCANF_NOT_ADDRESS', `scanf argument ${i + 2} must be an address: scanf stores what it reads into a variable, so it needs &${argE.k === 'id' ? argE.name : 'variable'}, not its value`, line)
      }
      return { v, spec: m[4], width: m[2] ? +m[2] : undefined, argE }
    })
    const inp = this.input
    let count = 0
    let ti = 0
    const skipWs = () => { while (this.inPos < inp.length && /\s/.test(inp[this.inPos])) this.inPos++ }
    for (let i = 0; i < fmt.length; i++) {
      const ch = fmt[i]
      if (/\s/.test(ch)) { skipWs(); continue }
      if (ch !== '%') { if (inp[this.inPos] === ch) { this.inPos++; continue } break }
      const m = /^%(\*?)(\d*)(hh|h|ll|l|L)?([diufFeEgGcs%])/.exec(fmt.slice(i))
      if (!m) break
      i += m[0].length - 1
      if (m[4] === '%') { skipWs(); if (inp[this.inPos] === '%') { this.inPos++; continue } break }
      const tgt = m[1] ? undefined : targets[ti++]
      if (m[4] !== 'c') skipWs()
      if (this.inPos >= inp.length) return { t: { k: 'int' }, v: count === 0 ? -1 : count }
      let text = ''
      if (m[4] === 'c') text = inp[this.inPos++]
      else if (m[4] === 's') { while (this.inPos < inp.length && !/\s/.test(inp[this.inPos]) && (!m[2] || text.length < +m[2])) text += inp[this.inPos++] }
      else {
        const re = /[diu]/.test(m[4]) ? /^[+-]?\d+/ : /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/
        const mm = re.exec(inp.slice(this.inPos))
        if (!mm) break
        text = mm[0]
        this.inPos += text.length
      }
      if (!tgt) continue
      const to = (tgt.v.t as { to: CType }).to
      const label = m[4] === 's' ? this.labelOf(tgt.v.v).replace(/\[0\]$/, '') : this.labelOf(tgt.v.v)
      if (m[4] === 's') {
        for (let k = 0; k < text.length; k++) this.writeScalar(tgt.v.v + k, { k: 'char' }, text.charCodeAt(k))
        this.writeScalar(tgt.v.v + text.length, { k: 'char' }, 0)
      } else {
        const num = m[4] === 'c' ? text.charCodeAt(0) : Number(text)
        this.storeRaw({ addr: tgt.v.v, t: to.k === 'void' ? { k: 'int' } : to, isConst: false, name: label }, { t: /[fFeEgG]/.test(m[4]) ? { k: 'double' } : { k: 'int' }, v: num }, tgt.argE)
      }
      this.ev({ k: 'input', target: label, value: text, line })
      this.events.push(`scanf read ${JSON.stringify(text)} from the input into ${label}`)
      count++
    }
    return { t: { k: 'int' }, v: count }
  }

  heapBlock(pv: number, who: string): Region {
    const r = this.regionAt(pv)
    if (!r || r.kind !== 'heap') throw new RuntimeErr('E_FREE_INVALID', `${who}() was given ${this.ptrText(pv)}, which is not memory from malloc()`, this.curLine)
    if (r.base !== pv) throw new RuntimeErr('E_FREE_INVALID', `${who}() must receive the start of the block (${hex(r.base)}), not ${hex(pv)}`, this.curLine)
    if (!r.alive) throw new RuntimeErr('E_DOUBLE_FREE', `double free: heap block #${r.label} was already released`, this.curLine)
    return r
  }
  cstr(addr: number): string {
    let s = ''
    for (let i = 0; i < 4096; i++) {
      const c = this.readScalar(addr + i, { k: 'char' }, 'string')
      if (c === 0) return s
      s += String.fromCharCode(c & 0xff)
    }
    throw new RuntimeErr('E_NO_TERMINATOR', "string has no '\\0' terminator", this.curLine)
  }
  format(fmt: string, args: Val[], e: Expr): string {
    let out = ''
    let ai = 0
    for (let i = 0; i < fmt.length; i++) {
      const ch = fmt[i]
      if (ch !== '%') { out += ch; continue }
      const m = /^%([-+ 0#]*)(\d+)?(?:\.(\d+))?(hh|h|ll|l|z)?([diucsfFpxXeg%])/.exec(fmt.slice(i))
      if (!m) { out += ch; continue }
      i += m[0].length - 1
      const [, flags, width, prec, , conv] = m
      if (conv === '%') { out += '%'; continue }
      const v = args[ai++]
      if (!v) throw new RuntimeErr('E_PRINTF_ARGS', `printf: '%${conv}' has no matching value`, e.line)
      let s: string
      switch (conv) {
        case 'd': case 'i': case 'u':
          if (v.t.k === 'ptr') throw new CompileError('E_PRINTF_TYPE', `format '%${conv}' expects an int, but the argument is a pointer (${typeStr(v.t)}). Use *name to print the value it points to, or %p to print the address.`, e.line)
          if (isFloatT(v.t)) throw new CompileError('E_PRINTF_FORMAT', `format '%${conv}' expects an int, but the argument is ${typeStr(v.t)} — use %f`, e.line)
          // %u shows a negative 32-bit value as the unsigned value it is in C (GCC comparison, PHASE6_BUG_FIXES.md B6-19)
          s = String(conv === 'u' && v.v < 0 && v.v >= -2147483648 ? Math.trunc(v.v) >>> 0 : Math.trunc(v.v)); break
        case 'c': s = String.fromCharCode(v.v & 0xff); break
        case 's':
          if (v.t.k !== 'ptr') throw new CompileError('E_PRINTF_FORMAT', `format '%s' expects a string (char *), but the argument is ${typeStr(v.t)}`, e.line)
          s = this.cstr(v.v); if (prec) s = s.slice(0, +prec); break
        case 'f': case 'F': s = (isFloatT(v.t) ? v.v : v.v).toFixed(prec ? +prec : 6); break
        case 'e': s = cExp(v.v, prec ? +prec : 6); break
        case 'g': s = cGeneral(v.v, prec === undefined ? 6 : +prec); break
        case 'p': s = v.v === 0 ? '(nil)' : hex(v.v); break
        case 'x': s = (v.v >>> 0).toString(16); break
        case 'X': s = (v.v >>> 0).toString(16).toUpperCase(); break
        default: s = String(v.v)
      }
      // C's sign flags for the signed conversions: '+' shows a plus sign, ' ' a space, in front of a non-negative value
      const signed = 'difFeg'.includes(conv)
      if (signed && !s.startsWith('-')) { if (flags.includes('+')) s = '+' + s; else if (flags.includes(' ')) s = ' ' + s }
      if (width) {
        const w = +width
        if (flags.includes('-')) s = s.padEnd(w)
        else if (flags.includes('0') && conv !== 's' && conv !== 'c' && conv !== 'p') {
          // zeros go after the sign: %05d of -42 is -0042, not 00-42
          const sign = signed && /^[-+ ]/.test(s) ? s[0] : ''
          s = sign + s.slice(sign.length).padStart(w - sign.length, '0')
        } else s = s.padStart(w, ' ')
      }
      out += s
    }
    return out
  }

  // ---- expressions
  rvAny(e: Expr): Val { return this.rv(e) }

  typeOfStatic(e: Expr): CType {
    switch (e.k) {
      case 'id': { const b = this.lookup(e.name); if (b) return b.t; break }
      case 'un':
        if (e.op === '*') { const t = this.typeOfStatic(e.e); if (t.k === 'ptr') return t.to; if (t.k === 'arr') return t.of }
        if (e.op === '&') return { k: 'ptr', to: this.typeOfStatic(e.e) }
        break
      case 'idx': { const t = this.typeOfStatic(e.a); if (t.k === 'ptr') return t.to; if (t.k === 'arr') return t.of; break }
      case 'mem': {
        let t = this.typeOfStatic(e.e)
        if (e.arrow && t.k === 'ptr') t = t.to
        if (t.k === 'struct') { const f = this.fields(t.name).find((x) => x.name === e.name); if (f) return f.t }
        break
      }
      case 'num': return e.f ? { k: 'double' } : { k: 'int' }
      case 'chr': return { k: 'char' }
      case 'str': return { k: 'arr', of: { k: 'char' }, n: e.v.length + 1 }
      case 'cast': return e.t
    }
    return this.rv(e).t
  }

  lv(e: Expr): LV {
    switch (e.k) {
      case 'id': {
        const b = this.lookup(e.name)
        if (!b) {
          if (this.p.funcs.has(e.name)) throw new CompileError('E_LVALUE', `'${e.name}' is a function and cannot be assigned`, e.line)
          throw new CompileError('E_UNDECLARED', `'${e.name}' undeclared`, e.line)
        }
        return { addr: b.addr, t: b.t, isConst: !!b.t.c, name: b.name }
      }
      case 'un':
        if (e.op === '*') {
          const p = this.rv(e.e)
          if (p.t.k !== 'ptr') throw new CompileError('E_DEREF_NONPTR', `invalid use of unary '*': '${exprText(e.e)}' is ${typeStr(p.t)}, not a pointer`, e.line)
          if (p.t.to.k === 'void') throw new CompileError('E_DEREF_VOID', 'cannot dereference a void * pointer — cast it to a typed pointer first', e.line)
          return { addr: p.v, t: p.t.to, isConst: !!p.t.to.c, name: '*' + exprText(e.e) }
        }
        break
      case 'idx': {
        const base = this.rv(e.a)
        const i = this.rv(e.i)
        let ptr = base, idx = i
        if (base.t.k !== 'ptr' && i.t.k === 'ptr') { ptr = i; idx = base }
        if (ptr.t.k !== 'ptr') throw new CompileError('E_SUBSCRIPT', `subscripted value '${exprText(e.a)}' is neither an array nor a pointer`, e.line)
        const et = ptr.t.to
        return { addr: ptr.v + Math.trunc(idx.v) * this.sizeOf(et), t: et, isConst: !!et.c, name: exprText(e) }
      }
      case 'mem': {
        let addr: number, st: CType
        if (e.arrow) {
          const p = this.rv(e.e)
          if (p.t.k !== 'ptr' || p.t.to.k !== 'struct') throw new CompileError('E_ARROW', `'->' needs a pointer to a struct, but '${exprText(e.e)}' is ${typeStr(p.t)}${p.t.k === 'struct' ? " — use '.' for a struct variable" : ''}`, e.line)
          addr = p.v
          st = p.t.to
        } else {
          let l: LV
          if (e.e.k === 'call') {
            const v = this.rv(e.e)
            if (v.t.k !== 'struct') throw new CompileError('E_DOT', `'.' needs a struct, but '${exprText(e.e)}' returns ${typeStr(v.t)}`, e.line)
            const r = this.newRegion('stack', this.sizeOf(v.t), this.alignOf(v.t), 'temporary', this.frame.id)
            this.initCells(r.base, v.t, false)
            this.writeStruct(r.base, v.t, v.sv!)
            l = { addr: r.base, t: v.t, isConst: true, name: exprText(e.e) }
          } else l = this.lv(e.e)
          if (l.t.k !== 'struct') throw new CompileError('E_DOT', `'.' needs a struct, but '${exprText(e.e)}' is ${typeStr(l.t)}${l.t.k === 'ptr' ? " — use '->' with a pointer" : ''}`, e.line)
          addr = l.addr
          st = l.t
        }
        const f = this.fields((st as { name: string }).name).find((x) => x.name === e.name)
        if (!f) throw new CompileError('E_MEMBER', `struct ${(st as { name: string }).name} has no member named '${e.name}'`, e.line)
        return { addr: addr + f.off, t: st.c ? { ...f.t, c: true } : f.t, isConst: !!st.c || !!f.t.c, name: exprText(e) }
      }
    }
    throw new CompileError('E_LVALUE', `'${exprText(e)}' cannot be assigned to (it is not a variable or memory location)`, e.line)
  }

  load(l: LV): Val {
    const t = l.t
    if (t.k === 'arr') return { t: { k: 'ptr', to: t.of }, v: l.addr }
    if (t.k === 'struct') {
      this.check(l.addr, this.sizeOf(t), false, l.name)
      return { t, v: l.addr, sv: this.scalars(t, l.addr).map((s) => this.readScalar(s.off, s.t, l.name)) }
    }
    if (t.k === 'fn') return { t: { k: 'ptr', to: t }, v: l.addr }
    return { t, v: this.readScalar(l.addr, t, l.name) }
  }
  writeStruct(addr: number, t: CType, sv: number[]) {
    this.scalars(t, addr).forEach((s, i) => this.writeScalar(s.off, s.t, sv[i]))
  }
  store(l: LV, v: Val, e: Expr) {
    if (l.isConst) throw new CompileError('E_CONST_ASSIGN', `assignment of read-only location '${l.name}' — it is declared const, so it cannot be changed`, e.line)
    this.storeRaw(l, v, e)
  }
  storeRaw(l: LV, v: Val, e: Expr) {
    if (l.t.k === 'arr') throw new CompileError('E_ARRAY_ASSIGN', `cannot assign to array '${l.name}' — copy elements one by one (or use strcpy for strings)`, e.line)
    if (l.t.k === 'struct') {
      const cv = this.convertFor(l.t, v, e, 'assign')
      this.writeStruct(l.addr, l.t, cv.sv!)
      const r = this.regionAt(l.addr)
      this.ev({ k: 'write', target: this.labelOf(l.addr), owner: r?.owner ?? r?.kind ?? '?', value: this.repr(l.t, cv), via: this.quiet ? 'init' : 'direct', region: r?.kind ?? 'stack' })
      return
    }
    const cv = this.convertFor(l.t, v, e, 'assign')
    const before = this.cells.get(l.addr)?.v
    const r = this.writeScalar(l.addr, l.t, cv.v)
    if (l.t.k === 'ptr' && cv.v) {
      const tr = this.regionAt(cv.v)
      if (tr && tr.kind === 'heap' && !tr.elem && l.t.to.k !== 'void') tr.elem = l.t.to
    }
    const cur = this.frame
    const label = this.labelOf(l.addr)
    const newText = l.t.k === 'ptr' ? this.ptrText(cv.v) : fmtNum(l.t, cv.v)
    const oldText = before === undefined ? '?' : l.t.k === 'ptr' ? this.ptrText(before) : fmtNum(l.t, before)
    const viaPtr = (r.kind === 'stack' && cur && r.frameId !== cur.id) || r.kind === 'heap'
    this.ev({ k: 'write', target: label, owner: r.owner ?? r.kind, value: l.t.k === 'ptr' ? this.ptrRepr(cv.v) : fmtNum(l.t, cv.v), via: this.quiet ? 'init' : viaPtr ? 'pointer' : 'direct', region: r.kind })
    if (this.quiet) return
    if (viaPtr) this.events.push(`Wrote ${newText} into ${label}${r.kind === 'stack' ? ` (owned by ${r.owner})` : ''} through a pointer — the original memory changed`)
    else this.events.push(`${label} changed: ${oldText} → ${newText}`)
  }

  arith(op: string, a: Val, b: Val, e: Expr): Val {
    this.noVoid(a, e)
    this.noVoid(b, e)
    // pointer arithmetic
    if (a.t.k === 'ptr' && isArith(b.t) && (op === '+' || op === '-')) {
      const s = this.sizeOf(a.t.to)
      return { t: a.t, v: a.v + (op === '+' ? 1 : -1) * Math.trunc(b.v) * s }
    }
    if (b.t.k === 'ptr' && isArith(a.t) && op === '+') return { t: b.t, v: b.v + Math.trunc(a.v) * this.sizeOf(b.t.to) }
    if (a.t.k === 'ptr' && b.t.k === 'ptr' && op === '-') return { t: { k: 'long' }, v: (a.v - b.v) / this.sizeOf(a.t.to) }
    if (['==', '!=', '<', '>', '<=', '>='].includes(op)) {
      const x = a.v, y = b.v
      const r = op === '==' ? x === y : op === '!=' ? x !== y : op === '<' ? x < y : op === '>' ? x > y : op === '<=' ? x <= y : x >= y
      return { t: { k: 'int' }, v: r ? 1 : 0 }
    }
    if (a.t.k === 'ptr' || b.t.k === 'ptr') throw new CompileError('E_PTR_ARITH', `invalid operands to '${op}' (${typeStr(a.t)} and ${typeStr(b.t)})`, e.line)
    if (a.t.k === 'struct' || b.t.k === 'struct') throw new CompileError('E_TYPE', `invalid operands to '${op}' (struct values)`, e.line)
    const fl = isFloatT(a.t) || isFloatT(b.t)
    const lng = a.t.k === 'long' || b.t.k === 'long'
    const rt: CType = fl ? { k: 'double' } : lng ? { k: 'long' } : { k: 'int' }
    let x = a.v, y = b.v
    let r: number
    switch (op) {
      case '+': r = x + y; break
      case '-': r = x - y; break
      case '*': r = fl || lng ? x * y : Math.imul(x, y); break
      case '/':
        if (!fl && y === 0) throw new RuntimeErr('E_DIV_ZERO', 'division by zero', e.line)
        r = fl ? x / y : Math.trunc(x / y); break
      case '%':
        if (fl) throw new CompileError('E_TYPE', "invalid operands to '%' (it only works with integers)", e.line)
        if (y === 0) throw new RuntimeErr('E_DIV_ZERO', 'division by zero (modulo)', e.line)
        r = x % y; break
      case '&': r = x & y; break
      case '|': r = x | y; break
      case '^': r = x ^ y; break
      case '<<': r = x << y; break
      case '>>': r = x >> y; break
      default: throw new CompileError('E_SYNTAX', `unknown operator ${op}`, e.line)
    }
    void x; void y
    return { t: rt, v: fl || lng ? r : r | 0 }
  }

  rv(e: Expr): Val {
    this.tick()
    switch (e.k) {
      case 'num': return { t: e.f ? { k: 'double' } : { k: 'int' }, v: e.v, lit: true }
      case 'chr': return { t: { k: 'char' }, v: e.v, lit: true }
      case 'null': return { t: { k: 'ptr', to: { k: 'void' } }, v: 0, lit: true }
      case 'str': {
        let a = this.strCache.get(e)
        if (a === undefined) {
          const r = this.newRegion('str', e.v.length + 1, 1, 'string literal')
          for (let i = 0; i <= e.v.length; i++) this.cells.set(r.base + i, { t: { k: 'char' }, v: i < e.v.length ? e.v.charCodeAt(i) : 0 })
          a = r.base
          this.strCache.set(e, a)
        }
        return { t: { k: 'ptr', to: { k: 'char' } }, v: a }
      }
      case 'id': {
        const b = this.lookup(e.name)
        if (!b) {
          const fd = this.p.funcs.get(e.name)
          if (fd) return { t: { k: 'ptr', to: { k: 'fn', ret: fd.ret, params: fd.params.map((p) => p.t) } }, v: this.fnAddr.get(e.name)! }
          throw new CompileError('E_UNDECLARED', `'${e.name}' undeclared`, e.line)
        }
        return this.load({ addr: b.addr, t: b.t, isConst: false, name: b.name })
      }
      case 'un': {
        switch (e.op) {
          case '&': {
            if (e.e.k === 'id' && !this.lookup(e.e.name) && this.p.funcs.has(e.e.name)) return this.rv(e.e)
            if (e.e.k === 'num' || e.e.k === 'chr') throw new CompileError('E_ADDR_OF_RVALUE', `cannot take the address (&) of a constant — & needs a variable`, e.line)
            if (e.e.k === 'call' || e.e.k === 'bin') throw new CompileError('E_ADDR_OF_RVALUE', `cannot take the address (&) of a temporary value '${exprText(e.e)}' — & needs a variable`, e.line)
            const l = this.lv(e.e)
            return { t: { k: 'ptr', to: l.t }, v: l.addr }
          }
          case '*': {
            const p = this.rv(e.e)
            if (p.t.k === 'ptr' && p.t.to.k === 'fn') return p
            return this.load(this.lv(e))
          }
          case '-': { const v = this.rv(e.e); this.noVoid(v, e); if (v.t.k === 'ptr') throw new CompileError('E_TYPE', 'cannot negate a pointer', e.line); return { t: v.t.k === 'char' ? { k: 'int' } : v.t, v: isFloatT(v.t) ? -v.v : -v.v | 0, lit: v.lit } }
          case '+': return this.rv(e.e)
          case '!': { const v = this.rv(e.e); this.noVoid(v, e); return { t: { k: 'int' }, v: v.v ? 0 : 1 } }
          case '~': { const v = this.rv(e.e); return { t: { k: 'int' }, v: ~v.v } }
          case 'pre++': case 'pre--': case 'post++': case 'post--': {
            const l = this.lv(e.e)
            const old = this.load(l)
            const delta = e.op.endsWith('++') ? 1 : -1
            const nv = l.t.k === 'ptr' ? { t: l.t, v: old.v + delta * this.sizeOf(l.t.to) } : { t: l.t, v: old.v + delta }
            this.store(l, nv, e)
            return e.op.startsWith('pre') ? { t: l.t, v: this.load(l).v } : old
          }
        }
        break
      }
      case 'bin': {
        if (e.op === '&&') { const a = this.rv(e.l); if (!a.v) return { t: { k: 'int' }, v: 0 }; return { t: { k: 'int' }, v: this.rv(e.r).v ? 1 : 0 } }
        if (e.op === '||') { const a = this.rv(e.l); if (a.v) return { t: { k: 'int' }, v: 1 }; return { t: { k: 'int' }, v: this.rv(e.r).v ? 1 : 0 } }
        return this.arith(e.op, this.rv(e.l), this.rv(e.r), e)
      }
      case 'assign': {
        const l = this.lv(e.l)
        let v: Val
        if (e.op === '=') v = this.withAllocTarget(l.t, () => this.rv(e.r))
        else {
          const cur = this.load(l)
          v = this.arith(e.op.slice(0, -1), cur, this.rv(e.r), e)
        }
        this.store(l, v, e.r)
        return this.load(l)
      }
      case 'tern': return this.rv(e.c).v ? this.rv(e.a) : this.rv(e.b)
      case 'comma': this.rv(e.l); return this.rv(e.r)
      case 'idx': case 'mem': return this.load(this.lv(e))
      case 'cast': {
        const v = this.rv(e.e)
        if (e.t.k === 'void') return { t: { k: 'void' }, v: 0 }
        if (e.t.k === 'ptr') {
          if (v.v) { const r = this.regionAt(v.v); if (r && r.kind === 'heap' && !r.elem && e.t.to.k !== 'void') r.elem = e.t.to }
          return { t: e.t, v: v.v }
        }
        return { t: e.t, v: this.conv(e.t, v) }
      }
      case 'sizeofT': return { t: { k: 'long' }, v: this.sizeOf(e.t), lit: true }
      case 'sizeofE': return { t: { k: 'long' }, v: this.sizeOf(this.typeOfStatic(e.e)), lit: true }
      case 'call': return this.call(e)
      case 'init': throw new CompileError('E_INIT', '{ ... } can only be used when declaring a variable', e.line)
    }
    throw new CompileError('E_UNSUPPORTED', 'unsupported expression', e.line)
  }

  call(e: Expr & { k: 'call' }): Val {
    let fd: FuncDecl | undefined
    let viaPtr = false
    if (e.f.k === 'id' && !this.lookup(e.f.name)) {
      fd = this.p.funcs.get(e.f.name)
      if (!fd) {
        if (BUILTINS.has(e.f.name)) return this.callBuiltin(e.f.name, e)
        throw new CompileError('E_UNDECLARED', `implicit declaration of function '${e.f.name}' (no such function)`, e.line)
      }
    } else {
      const fv = this.rv(e.f)
      if (fv.t.k !== 'ptr' || fv.t.to.k !== 'fn') throw new CompileError('E_NOT_FN', `'${exprText(e.f)}' is not a function or function pointer`, e.line)
      if (fv.v === 0) throw new RuntimeErr('E_NULL_DEREF', 'calling a NULL function pointer', e.line)
      const name = this.fnByAddr.get(fv.v)
      if (!name) throw new RuntimeErr('E_UNINIT_PTR', 'calling through a function pointer that does not hold a function address', e.line)
      fd = this.p.funcs.get(name)!
      this.events.push(`Called ${name} through the function pointer ${exprText(e.f)}`)
      viaPtr = true
    }
    const args = e.args.map((a) => this.rv(a))
    const callLine = this.curLine
    const r = this.callUser(fd, args, e.line, e.args, viaPtr)
    this.curLine = callLine
    if (r && r.t.k !== 'void') this.events.push(`Back in ${this.frame.fn.name}: ${fd.name}(...) gave back ${r.t.k === 'ptr' ? this.ptrText(r.v) : r.t.k === 'struct' ? 'a struct' : fmtNum(r.t, r.v)}`)
    else this.events.push(`Back in ${this.frame.fn.name}: ${fd.name} finished and its frame was removed`)
    return r ?? { t: { k: 'void' }, v: 0 }
  }
}

class ExitSig { code: number; constructor(c: number) { this.code = c } }

export function exprText(e: Expr): string {
  switch (e.k) {
    case 'num': return String(e.v)
    case 'chr': return `'${e.v === 0 ? '\\0' : String.fromCharCode(e.v)}'`
    case 'str': return JSON.stringify(e.v)
    case 'id': return e.name
    case 'null': return 'NULL'
    case 'bin': return `${exprText(e.l)} ${e.op} ${exprText(e.r)}`
    case 'assign': return `${exprText(e.l)} ${e.op} ${exprText(e.r)}`
    case 'un':
      if (e.op.startsWith('pre')) return e.op.slice(3) + exprText(e.e)
      if (e.op.startsWith('post')) return exprText(e.e) + e.op.slice(4)
      return e.op + exprText(e.e)
    case 'tern': return `${exprText(e.c)} ? ${exprText(e.a)} : ${exprText(e.b)}`
    case 'call': return `${exprText(e.f)}(${e.args.map(exprText).join(', ')})`
    case 'idx': return `${exprText(e.a)}[${exprText(e.i)}]`
    case 'mem': return `${exprText(e.e)}${e.arrow ? '->' : '.'}${e.name}`
    case 'cast': return `(${typeStr(e.t)})${exprText(e.e)}`
    case 'sizeofT': return `sizeof(${typeStr(e.t)})`
    case 'sizeofE': return `sizeof(${exprText(e.e)})`
    case 'comma': return `${exprText(e.l)}, ${exprText(e.r)}`
    case 'init': return '{…}'
  }
}
