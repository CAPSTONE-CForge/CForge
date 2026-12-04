// Structural rubric criteria (proposal: "concept-specific coding criteria … checked by tests and static code features").
// Each rule is decided on the parsed program (the interpreter's own parser), not on the spelling of the source: names of
// parameters and locals are free, any equivalent construct counts (p[i] or *(p + i), a helper function that does the
// work, …). A rule names only the functions the activity itself fixes (the given signature or the given helpers).
import type { CType, Expr, FuncDecl, Stmt } from '../c/ast'
import { lex, parse, type Program } from '../c/parser'

export type Rule =
  | { r: 'prototype'; fn: string }
  | { r: 'signature'; fn: string }
  | { r: 'calls'; fn: string; callee: string }
  | { r: 'recursive'; fn: string }
  | { r: 'no-loop'; fn: string }
  | { r: 'all-paths-return'; fn: string }
  | { r: 'no-output'; fn: string }
  | { r: 'uses-params'; fn: string }
  | { r: 'static-local'; fn: string }
  | { r: 'no-globals'; fn: string }
  | { r: 'writes-through'; fn: string }
  | { r: 'no-write-through'; fn: string; param: number }
  | { r: 'const-readonly'; fn: string }
  | { r: 'pointer-arith'; fn: string }
  | { r: 'null-guard'; fn: string }
  | { r: 'alloc-sizeof'; fn: string }
  | { r: 'alloc-checked'; fn: string }
  | { r: 'size-param'; fn: string }
  | { r: 'no-sizeof-param'; fn: string }
  | { r: 'struct-pointer'; fn: string }
  | { r: 'callback'; fn: string }
  | { r: 'pass-function'; caller: string; callee: string }
  | { r: 'pass-address'; caller: string; callee: string }
  | { r: 'uses-result'; caller: string; callee: string }
  | { r: 'double-pointer'; fn: string }
  | { r: 'terminator'; fn: string }
  | { r: 'no-local-address'; fn: string }
  | { r: 'pointer-init'; fn: string }
  | { r: 'no-library'; fn: string; names: string[] }
  | { r: 'free-all'; fn: string }
  | { r: 'uses-global'; fn: string }
  | { r: 'no-shadow'; fn: string }
  | { r: 'no-empty-if'; fn: string }
  | { r: 'no-dead-code'; fn: string }
  | { r: 'no-useless-expr'; fn: string }
  | { r: 'loop-progress'; fn: string }
  | { r: 'allocates'; fn: string }
  | { r: 'pass-value'; caller: string; callee: string }
  | { r: 'buffer-fits'; fn: string }

export type RuleName = Rule['r']
/** Every rule kind decide() implements (the content validator rejects any other). */
export const RULE_KINDS: readonly RuleName[] = [
  'prototype', 'signature', 'calls', 'recursive', 'no-loop', 'all-paths-return', 'no-output', 'uses-params', 'static-local', 'no-globals',
  'writes-through', 'no-write-through', 'const-readonly', 'pointer-arith', 'null-guard', 'alloc-sizeof', 'alloc-checked', 'size-param',
  'no-sizeof-param', 'struct-pointer', 'callback', 'pass-function', 'pass-address', 'uses-result', 'double-pointer', 'terminator',
  'no-local-address', 'pointer-init', 'no-library', 'free-all', 'uses-global', 'no-shadow', 'no-empty-if', 'no-dead-code',
  'no-useless-expr', 'loop-progress', 'allocates', 'pass-value', 'buffer-fits',
]

/** The program a rule is decided on: the student's code parsed once, plus the reference's for `signature`. */
export type Analysis = { prog: Program; src: string; ref?: Program }

export function analyse(src: string, refSrc?: string): Analysis | null {
  try {
    const prog = parse(src)
    let ref: Program | undefined
    try { ref = refSrc ? parse(refSrc) : undefined } catch { ref = undefined }
    return { prog, src, ref }
  } catch {
    return null
  }
}

// ------------------------------------------------------------------------------------------------------------- walking
function eachStmt(s: Stmt | undefined, f: (s: Stmt) => void) {
  if (!s) return
  f(s)
  switch (s.k) {
    case 'block': s.body.forEach((x) => eachStmt(x, f)); break
    case 'if': eachStmt(s.a, f); eachStmt(s.b, f); break
    case 'while': case 'dowhile': eachStmt(s.body, f); break
    case 'for': eachStmt(s.init, f); eachStmt(s.body, f); break
    case 'switch': eachStmt(s.body, f); break
  }
}
function stmtExprs(s: Stmt): Expr[] {
  switch (s.k) {
    case 'decl': return s.items.flatMap((d) => (d.init ? [d.init] : []))
    case 'expr': return [s.e]
    case 'if': case 'while': case 'dowhile': return [s.c]
    case 'for': return [...(s.c ? [s.c] : []), ...(s.step ? [s.step] : [])]
    case 'ret': return s.e ? [s.e] : []
    case 'switch': return [s.e]
    case 'case': return [s.v]
    default: return []
  }
}
function eachExpr(e: Expr | undefined, f: (e: Expr) => void) {
  if (!e) return
  f(e)
  switch (e.k) {
    case 'bin': case 'assign': case 'comma': eachExpr(e.l, f); eachExpr(e.r, f); break
    case 'un': case 'cast': case 'sizeofE': eachExpr(e.e, f); break
    case 'tern': eachExpr(e.c, f); eachExpr(e.a, f); eachExpr(e.b, f); break
    case 'call': eachExpr(e.f, f); e.args.forEach((a) => eachExpr(a, f)); break
    case 'idx': eachExpr(e.a, f); eachExpr(e.i, f); break
    case 'mem': eachExpr(e.e, f); break
    case 'init': e.items.forEach((x) => eachExpr(x.e, f)); break
  }
}
/** Every expression in a function body. */
function exprsOf(fd: FuncDecl): Expr[] {
  const out: Expr[] = []
  eachStmt(fd.body, (s) => stmtExprs(s).forEach((e) => eachExpr(e, (x) => out.push(x))))
  return out
}
/** Conditions of if / loops / ?: in a function body. */
function conditionsOf(fd: FuncDecl): Expr[] {
  const out: Expr[] = []
  eachStmt(fd.body, (s) => { if (s.k === 'if' || s.k === 'while' || s.k === 'dowhile') out.push(s.c); if (s.k === 'for' && s.c) out.push(s.c) })
  for (const e of exprsOf(fd)) if (e.k === 'tern') out.push(e.c)
  return out
}
const callee = (e: Expr): string | null => (e.k === 'call' ? (e.f.k === 'id' ? e.f.name : e.f.k === 'un' && e.f.op === '*' && e.f.e.k === 'id' ? e.f.e.name : null) : null)
const callsIn = (fd: FuncDecl) => exprsOf(fd).filter((e) => e.k === 'call')

/** Types of the names visible in a function: globals, then parameters, then locals (a later declaration wins). */
function scope(a: Analysis, fd: FuncDecl): Map<string, CType> {
  const m = new Map<string, CType>()
  for (const g of a.prog.globals) m.set(g.name, g.t)
  for (const p of fd.params) if (p.name) m.set(p.name, p.t)
  eachStmt(fd.body, (s) => { if (s.k === 'decl') for (const d of s.items) m.set(d.name, d.t) })
  return m
}
const isPtr = (t?: CType) => !!t && t.k === 'ptr'
const isPtrOrArr = (t?: CType) => !!t && (t.k === 'ptr' || t.k === 'arr')
const isIntLike = (t?: CType) => !!t && ['int', 'long', 'char', 'bool'].includes(t.k)
/** The variable an lvalue or pointer expression starts from. */
function root(e: Expr): string | null {
  switch (e.k) {
    case 'id': return e.name
    case 'un': return root(e.e)
    case 'idx': return root(e.a)
    case 'mem': return root(e.e)
    case 'bin': return root(e.l) ?? root(e.r)
    case 'cast': return root(e.e)
    default: return null
  }
}
/** Lvalues assigned or incremented in a function. */
function writes(fd: FuncDecl): Expr[] {
  const out: Expr[] = []
  for (const e of exprsOf(fd)) {
    if (e.k === 'assign') out.push(e.l)
    if (e.k === 'un' && /^(pre|post)(\+\+|--)$/.test(e.op)) out.push(e.e)
  }
  return out
}
/** An lvalue that reaches memory through a pointer: *p, p[i], p->f, *(p + i). Returns the pointer variable. */
function throughPointer(l: Expr, types: Map<string, CType>): string | null {
  if (l.k === 'un' && l.op === '*') return root(l.e)
  if (l.k === 'mem' && l.arrow) return root(l.e)
  if (l.k === 'mem') return throughPointer(l.e, types)
  if (l.k === 'idx') {
    const r = root(l.a)
    return r && isPtr(types.get(r)) ? r : l.a.k === 'idx' || l.a.k === 'mem' || l.a.k === 'un' ? throughPointer(l.a, types) : null
  }
  return null
}
const PRINTERS = new Set(['printf', 'puts', 'putchar', 'fputs', 'fprintf'])
const ALLOCATORS = new Set(['malloc', 'calloc', 'realloc'])

function returnsAlways(s: Stmt | undefined): boolean {
  if (!s) return false
  switch (s.k) {
    case 'ret': return true
    case 'block': return s.body.some(returnsAlways)
    case 'if': return !!s.b && returnsAlways(s.a) && returnsAlways(s.b)
    case 'while': case 'for': {
      const forever = s.k === 'while' ? s.c.k === 'num' && s.c.v !== 0 : !s.c
      let brk = false
      eachStmt(s.body, (x) => { if (x.k === 'break') brk = true })
      return forever && !brk
    }
    case 'dowhile': return returnsAlways(s.body)
    default: return false
  }
}
/** Functions reachable from `fn` through calls between the program's own functions. */
function reachable(a: Analysis, fn: string): Set<string> {
  const seen = new Set<string>()
  const stack = [fn]
  while (stack.length) {
    const f = a.prog.funcs.get(stack.pop()!)
    if (!f?.body) continue
    for (const c of callsIn(f)) {
      const n = callee(c)
      if (n && a.prog.funcs.get(n)?.body && !seen.has(n)) { seen.add(n); stack.push(n) }
    }
  }
  return seen
}
/** The function and every helper of the program it calls (the work may be done in a helper). */
function family(a: Analysis, fn: string): FuncDecl[] {
  return [fn, ...reachable(a, fn)].map((n) => a.prog.funcs.get(n)).filter((f): f is FuncDecl => !!f?.body)
}

// ----------------------------------------------------------------------------------------------------------- types
function norm(t: CType, top = true): string {
  switch (t.k) {
    case 'ptr': return `${t.to.k === 'fn' ? '' : t.to.c ? 'const ' : ''}${norm(t.to, false)}*`
    case 'arr': return `${norm(t.of, false)}*`
    case 'struct': return `struct ${t.name}`
    case 'fn': return `${norm(t.ret)}(${t.params.map((p) => norm(p)).join(',')})`
    default: return top ? t.k : t.k
  }
}
const sig = (f: FuncDecl) => `${norm(f.ret)} (${f.params.map((p) => norm(p.t)).join(', ')})`

/** Top-level prototypes in the source (declarations ending with `;`): name → token index and parsed declaration. */
function prototypes(src: string): Map<string, { pos: number; decl?: FuncDecl }> {
  const out = new Map<string, { pos: number; decl?: FuncDecl }>()
  let toks
  try { toks = lex(src) } catch { return out }
  let depth = 0, start = 0
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]
    if (t.t === 'op' && t.v === '{') depth++
    else if (t.t === 'op' && t.v === '}') { depth--; if (depth === 0) start = i + 1 }
    else if (depth === 0 && t.t === 'op' && t.v === ';') {
      const stmt = toks.slice(start, i + 1)
      const open = stmt.findIndex((x) => x.t === 'op' && x.v === '(')
      const name = open > 0 && stmt[open - 1].t === 'id' ? stmt[open - 1].v : null
      if (name && !stmt.some((x) => x.t === 'op' && x.v === '=') && !stmt.some((x) => x.t === 'kw' && x.v === 'typedef')) {
        let decl: FuncDecl | undefined
        try { decl = parse(stmt.map((x) => (x.t === 'str' ? JSON.stringify(x.v) : x.v)).join(' ')).funcs.get(name) } catch { decl = undefined }
        if (!out.has(name)) out.set(name, { pos: start, decl })
      }
      start = i + 1
    }
  }
  return out
}

// ----------------------------------------------------------------------------------------------------------- rules
/** Decides one rule on the student's program. A function the rule names but the program lacks fails the rule. */
export function decide(rule: Rule, a: Analysis): boolean {
  const P = a.prog
  const fnOf = (name: string) => { const f = P.funcs.get(name); return f?.body ? f : null }
  switch (rule.r) {
    case 'prototype': {
      const def = fnOf(rule.fn)
      const proto = prototypes(a.src).get(rule.fn)
      if (!def || !proto?.decl) return false
      // the prototype comes before the first call from another function and matches the definition
      const firstCall = P.callSites.filter((c) => c.name === rule.fn).map((c) => c.pos).sort((x, y) => x - y)[0]
      return (firstCall === undefined || proto.pos < firstCall) && sig(proto.decl) === sig(def)
    }
    case 'signature': {
      const def = fnOf(rule.fn), ref = a.ref?.funcs.get(rule.fn)
      return !!def && !!ref && sig(def) === sig(ref)
    }
    case 'calls': {
      if (!fnOf(rule.fn)) return false
      return family(a, rule.fn).some((f) => callsIn(f).some((c) => callee(c) === rule.callee))
    }
    case 'recursive': {
      if (!fnOf(rule.fn)) return false
      return [rule.fn, ...reachable(a, rule.fn)].some((g) => reachable(a, g).has(g))
    }
    case 'no-loop': {
      const f = fnOf(rule.fn)
      if (!f) return false
      let loop = false
      for (const g of family(a, rule.fn)) eachStmt(g.body, (s) => { if (s.k === 'while' || s.k === 'for' || s.k === 'dowhile') loop = true })
      return !loop
    }
    case 'all-paths-return': {
      const f = fnOf(rule.fn)
      return !!f && (f.ret.k === 'void' || returnsAlways(f.body))
    }
    case 'no-output': {
      const f = fnOf(rule.fn)
      return !!f && !family(a, rule.fn).some((g) => callsIn(g).some((c) => PRINTERS.has(callee(c) ?? '')))
    }
    case 'uses-params': {
      const f = fnOf(rule.fn)
      if (!f) return false
      const used = new Set(exprsOf(f).filter((e) => e.k === 'id').map((e) => (e as { name: string }).name))
      return f.params.every((p) => !p.name || used.has(p.name))
    }
    case 'static-local': {
      const f = fnOf(rule.fn)
      let st = false
      if (f) eachStmt(f.body, (s) => { if (s.k === 'decl' && s.items.some((d) => d.isStatic)) st = true })
      return st
    }
    case 'no-globals': {
      const f = fnOf(rule.fn)
      if (!f) return false
      const local = new Set<string>(f.params.map((p) => p.name ?? ''))
      eachStmt(f.body, (s) => { if (s.k === 'decl') s.items.forEach((d) => local.add(d.name)) })
      const globals = new Set(P.globals.map((g) => g.name))
      return !exprsOf(f).some((e) => e.k === 'id' && globals.has(e.name) && !local.has(e.name))
    }
    case 'writes-through': {
      if (!fnOf(rule.fn)) return false
      return family(a, rule.fn).some((f) => { const ty = scope(a, f); return writes(f).some((l) => { const r = throughPointer(l, ty); return !!r && isPtrOrArr(ty.get(r)) }) })
    }
    case 'no-write-through': {
      const f = fnOf(rule.fn)
      const p = f?.params[rule.param]?.name
      if (!f || !p) return false
      const ty = scope(a, f)
      return !writes(f).some((l) => throughPointer(l, ty) === p)
    }
    case 'const-readonly': {
      const f = fnOf(rule.fn)
      if (!f) return false
      const ty = scope(a, f)
      const written = new Set(writes(f).map((l) => throughPointer(l, ty)).filter(Boolean))
      // a pointer parameter handed to another function is left alone: the callee's contract decides
      const passed = new Set(callsIn(f).flatMap((c) => (c.k === 'call' ? c.args.filter((x) => x.k === 'id' || (x.k === 'bin' && (x.op === '+' || x.op === '-'))).map(root) : [])))
      const readOnly = f.params.filter((p) => p.name && p.t.k === 'ptr' && p.t.to.k !== 'fn' && p.t.to.k !== 'ptr' && !written.has(p.name) && !passed.has(p.name))
      return readOnly.length > 0 && readOnly.every((p) => p.t.k === 'ptr' && !!p.t.to.c)
    }
    case 'pointer-arith': {
      if (!fnOf(rule.fn)) return false
      return family(a, rule.fn).some((f) => {
        const ty = scope(a, f)
        const pv = (e: Expr) => e.k === 'id' && isPtr(ty.get(e.name))
        return exprsOf(f).some((e) =>
          (e.k === 'bin' && (e.op === '+' || e.op === '-') && (pv(e.l) || pv(e.r))) ||
          (e.k === 'un' && /^(pre|post)(\+\+|--)$/.test(e.op) && pv(e.e)) ||
          (e.k === 'assign' && (e.op === '+=' || e.op === '-=') && pv(e.l)))
      })
    }
    case 'null-guard': {
      if (!fnOf(rule.fn)) return false
      return family(a, rule.fn).some((f) => {
        const ty = scope(a, f)
        const pv = (e: Expr) => (e.k === 'id' && isPtr(ty.get(e.name))) || (e.k === 'assign' && e.l.k === 'id' && isPtr(ty.get(e.l.name)))
        const zero = (e: Expr) => e.k === 'null' || (e.k === 'num' && e.v === 0) || (e.k === 'cast' && (e.e.k === 'num' && e.e.v === 0))
        let ok = false
        for (const c of conditionsOf(f)) eachExpr(c, (e) => {
          if (e.k === 'bin' && (e.op === '==' || e.op === '!=') && ((pv(e.l) && zero(e.r)) || (pv(e.r) && zero(e.l)))) ok = true
          if (e.k === 'un' && e.op === '!' && pv(e.e)) ok = true
        })
        for (const c of conditionsOf(f)) if (pv(c) || (c.k === 'bin' && (c.op === '&&' || c.op === '||') && (pv(c.l) || pv(c.r)))) ok = true
        return ok
      })
    }
    case 'alloc-sizeof': {
      if (!fnOf(rule.fn)) return false
      const allocs = family(a, rule.fn).flatMap((f) => callsIn(f).filter((c) => ALLOCATORS.has(callee(c) ?? '')))
      const hasSizeof = (c: Expr) => { let s = false; if (c.k === 'call') c.args.forEach((x) => eachExpr(x, (y) => { if (y.k === 'sizeofT' || y.k === 'sizeofE') s = true })); return s }
      return allocs.length > 0 && allocs.every(hasSizeof)
    }
    case 'alloc-checked': {
      if (!fnOf(rule.fn)) return false
      return family(a, rule.fn).some((f) => {
        const held = new Set<string>()
        for (const e of exprsOf(f)) if (e.k === 'assign' && e.l.k === 'id' && e.r.k !== 'id' && hasAlloc(e.r)) held.add(e.l.name)
        eachStmt(f.body, (s) => { if (s.k === 'decl') s.items.forEach((d) => { if (d.init && hasAlloc(d.init)) held.add(d.name) }) })
        if (!held.size) return false
        let ok = false
        const zero = (e: Expr) => e.k === 'null' || (e.k === 'num' && e.v === 0)
        const isHeld = (e: Expr) => (e.k === 'id' && held.has(e.name)) || (e.k === 'assign' && e.l.k === 'id' && held.has(e.l.name))
        for (const c of conditionsOf(f)) {
          if (isHeld(c)) ok = true
          eachExpr(c, (e) => {
            if (e.k === 'bin' && (e.op === '==' || e.op === '!=') && ((isHeld(e.l) && zero(e.r)) || (isHeld(e.r) && zero(e.l)))) ok = true
            if (e.k === 'un' && e.op === '!' && isHeld(e.e)) ok = true
            if (e.k === 'bin' && (e.op === '&&' || e.op === '||') && (isHeld(e.l) || isHeld(e.r))) ok = true
          })
        }
        return ok
      })
    }
    case 'size-param': {
      const f = fnOf(rule.fn)
      if (!f) return false
      const ints = f.params.filter((p) => p.name && isIntLike(p.t)).map((p) => p.name!)
      if (!f.params.some((p) => isPtr(p.t)) || !ints.length) return false
      const inLoop = new Set<string>()
      eachStmt(f.body, (s) => { const c = s.k === 'for' ? s.c : s.k === 'while' || s.k === 'dowhile' ? s.c : undefined; if (c) eachExpr(c, (e) => { if (e.k === 'id') inLoop.add(e.name) }) })
      // the size may also bound a loop in a helper it is passed to
      const passedOn = callsIn(f).some((c) => c.k === 'call' && c.args.some((x) => x.k === 'id' && ints.includes(x.name)))
      return ints.some((n) => inLoop.has(n)) || passedOn
    }
    case 'no-sizeof-param': {
      const f = fnOf(rule.fn)
      if (!f) return false
      const ptrs = new Set(f.params.filter((p) => isPtr(p.t)).map((p) => p.name))
      return !exprsOf(f).some((e) => e.k === 'sizeofE' && e.e.k === 'id' && ptrs.has(e.e.name))
    }
    case 'struct-pointer': {
      const f = fnOf(rule.fn)
      if (!f) return false
      const sp = new Set(f.params.filter((p) => p.t.k === 'ptr' && p.t.to.k === 'struct').map((p) => p.name))
      if (!sp.size) return false
      return family(a, rule.fn).some((g) => exprsOf(g).some((e) => e.k === 'mem' && (e.arrow || (e.e.k === 'un' && e.e.op === '*')) && sp.has(root(e.e) ?? ''))) ||
        callsIn(f).some((c) => c.k === 'call' && c.args.some((x) => x.k === 'id' && sp.has(x.name)))
    }
    case 'callback': {
      const f = fnOf(rule.fn)
      if (!f) return false
      const fp = new Set(f.params.filter((p) => p.t.k === 'ptr' && p.t.to.k === 'fn').map((p) => p.name))
      return fp.size > 0 && callsIn(f).some((c) => fp.has(callee(c) ?? ''))
    }
    case 'pass-function': {
      const f = fnOf(rule.caller)
      return !!f && callsIn(f).some((c) => c.k === 'call' && callee(c) === rule.callee && c.args.some((x) => x.k === 'id' && P.funcs.has(x.name)))
    }
    case 'pass-address': {
      const f = fnOf(rule.caller)
      if (!f) return false
      // an address: &x, or a pointer variable that holds one
      const ty = scope(a, f)
      return callsIn(f).some((c) => c.k === 'call' && callee(c) === rule.callee && c.args.some((x) => (x.k === 'un' && x.op === '&') || (x.k === 'id' && isPtr(ty.get(x.name)))))
    }
    case 'uses-result': {
      const f = fnOf(rule.caller)
      if (!f) return false
      const all = callsIn(f).filter((c) => callee(c) === rule.callee)
      const discarded: Expr[] = []
      eachStmt(f.body, (s) => { if (s.k === 'expr' && s.e.k === 'call' && callee(s.e) === rule.callee) discarded.push(s.e) })
      return all.length > 0 && discarded.length === 0
    }
    case 'double-pointer': {
      const f = fnOf(rule.fn)
      if (!f) return false
      const pp = new Set(f.params.filter((p) => p.t.k === 'ptr' && p.t.to.k === 'ptr').map((p) => p.name))
      return pp.size > 0 && writes(f).some((l) => l.k === 'un' && l.op === '*' && l.e.k === 'id' && pp.has(l.e.name))
    }
    case 'terminator': {
      if (!fnOf(rule.fn)) return false
      return family(a, rule.fn).some((f) => {
        const ty = scope(a, f)
        // '\0', or 0 written into a char string (s[n] = 0 is the same terminator); 0 written into an int array is not
        const charStr = (l: Expr) => { const r = root(l); const t = r ? ty.get(r) : undefined; return !!t && (t.k === 'ptr' ? t.to : t.k === 'arr' ? t.of : t).k === 'char' }
        const nul = (e: Expr, l: Expr) => (e.k === 'chr' && e.v === 0) || (e.k === 'num' && e.v === 0 && charStr(l))
        const elem = (e: Expr) => (e.k === 'un' && e.op === '*') || e.k === 'idx'
        let ok = false
        eachStmt(f.body, (s) => {
          const c = s.k === 'for' ? s.c : s.k === 'while' || s.k === 'dowhile' ? s.c : undefined
          if (!c) return
          if (elem(c)) ok = true
          eachExpr(c, (e) => { if (e.k === 'chr' && e.v === 0) ok = true; if (e.k === 'bin' && (e.op === '&&' || e.op === '||') && (elem(e.l) || elem(e.r))) ok = true })
        })
        for (const e of exprsOf(f)) if (e.k === 'assign' && e.op === '=' && nul(e.r, e.l) && (throughPointer(e.l, ty) || e.l.k === 'idx')) ok = true
        // the library's string functions stop at the terminator too
        if (callsIn(f).some((c) => ['strlen', 'strcpy', 'strncpy', 'strcat'].includes(callee(c) ?? ''))) ok = true
        return ok
      })
    }
    case 'no-local-address': {
      const f = fnOf(rule.fn)
      if (!f) return false
      const locals = new Map<string, CType>()
      eachStmt(f.body, (s) => { if (s.k === 'decl') s.items.forEach((d) => { if (!d.isStatic) locals.set(d.name, d.t) }) })
      let bad = false
      eachStmt(f.body, (s) => {
        if (s.k !== 'ret' || !s.e) return
        const e = s.e.k === 'cast' ? s.e.e : s.e
        if (e.k === 'un' && e.op === '&' && e.e.k === 'id' && locals.has(e.e.name)) bad = true
        if (e.k === 'id' && locals.get(e.name)?.k === 'arr') bad = true
      })
      return !bad
    }
    case 'pointer-init': {
      // every pointer receives a value (at its declaration or by an assignment) before anything reads it
      const f = fnOf(rule.fn)
      if (!f) return false
      const unset = new Set<string>()
      let ok = true
      const visit = (e: Expr | undefined): void => {
        if (!e) return
        if (e.k === 'assign' && e.op === '=' && e.l.k === 'id') { visit(e.r); unset.delete(e.l.name); return }
        if (e.k === 'id' && unset.has(e.name)) ok = false
        if (e.k === 'un' && e.op === '&' && e.e.k === 'id') { unset.delete(e.e.name); return } // its address handed out (set elsewhere)
        for (const v of Object.values(e)) {
          if (v && typeof v === 'object') { if (Array.isArray(v)) v.forEach((x) => x && typeof x === 'object' && 'k' in x && visit(x as Expr)); else if ('k' in v) visit(v as Expr) }
        }
      }
      eachStmt(f.body, (s) => {
        if (s.k === 'decl') { s.items.forEach((d) => { visit(d.init); if (d.t.k === 'ptr' && !d.init && !d.isStatic) unset.add(d.name) }); return }
        stmtExprs(s).forEach(visit)
      })
      return ok
    }
    case 'pass-value': {
      const f = fnOf(rule.caller)
      if (!f) return false
      const ty = scope(a, f)
      const calls = callsIn(f).filter((c) => callee(c) === rule.callee)
      return calls.length > 0 && calls.every((c) => c.k === 'call' && !c.args.some((x) => (x.k === 'un' && x.op === '&') || (x.k === 'id' && isPtr(ty.get(x.name)))))
    }
    case 'buffer-fits': {
      // every string copied into a local char array (strcpy / strcat from literals) fits with its terminator
      const f = fnOf(rule.fn)
      if (!f) return false
      const size = new Map<string, number>()
      eachStmt(f.body, (s) => { if (s.k === 'decl') s.items.forEach((d) => { if (d.t.k === 'arr' && d.t.of.k === 'char') size.set(d.name, d.t.n > 0 ? d.t.n : d.init?.k === 'str' ? d.init.v.length + 1 : -1) }) })
      const used = new Map<string, number>()
      let ok = true, any = false
      for (const c of callsIn(f)) {
        const n = callee(c)
        if (c.k !== 'call' || (n !== 'strcpy' && n !== 'strcat') || c.args[0]?.k !== 'id' || c.args[1]?.k !== 'str') continue
        const dst = c.args[0].name, cap = size.get(dst)
        if (cap === undefined || cap < 0) continue
        any = true
        const len = (n === 'strcat' ? used.get(dst) ?? 0 : 0) + c.args[1].v.length
        used.set(dst, len)
        if (len + 1 > cap) ok = false
      }
      return any && ok
    }
    case 'no-library': {
      if (!fnOf(rule.fn)) return false
      return !family(a, rule.fn).some((f) => callsIn(f).some((c) => rule.names.includes(callee(c) ?? '')))
    }
    case 'uses-global': {
      const f = fnOf(rule.fn)
      if (!f) return false
      const local = new Set<string>(f.params.map((p) => p.name ?? ''))
      eachStmt(f.body, (s) => { if (s.k === 'decl') s.items.forEach((d) => local.add(d.name)) })
      const globals = new Set(P.globals.map((g) => g.name))
      return exprsOf(f).some((e) => e.k === 'id' && globals.has(e.name) && !local.has(e.name))
    }
    case 'no-shadow': {
      const f = fnOf(rule.fn)
      if (!f) return false
      let ok = true
      const walk = (s: Stmt | undefined, outer: Set<string>) => {
        if (!s) return
        if (s.k === 'block') {
          const here = new Set(outer)
          for (const x of s.body) {
            if (x.k === 'decl') for (const d of x.items) { if (outer.has(d.name)) ok = false; here.add(d.name) }
            else walk(x, here)
          }
          return
        }
        if (s.k === 'if') { walk(s.a, outer); walk(s.b, outer) }
        else if (s.k === 'while' || s.k === 'dowhile') walk(s.body, outer)
        else if (s.k === 'for') {
          const here = new Set(outer)
          if (s.init?.k === 'decl') for (const d of s.init.items) { if (outer.has(d.name)) ok = false; here.add(d.name) }
          walk(s.body, here)
        } else if (s.k === 'switch') walk(s.body, outer)
      }
      // the function's own block is the scope of its parameters
      const top = new Set(f.params.map((p) => p.name ?? ''))
      const body = f.body!
      const here = new Set(top)
      for (const x of body.body) {
        if (x.k === 'decl') for (const d of x.items) { if (top.has(d.name)) ok = false; here.add(d.name) }
        else walk(x, here)
      }
      return ok
    }
    case 'no-empty-if': {
      const f = fnOf(rule.fn)
      if (!f) return false
      let ok = true
      eachStmt(f.body, (s) => { if (s.k === 'if' && s.a.k === 'empty') ok = false })
      return ok
    }
    case 'no-dead-code': {
      // no statement follows a return, break or continue in the same block (a case label makes the next one reachable)
      const f = fnOf(rule.fn)
      if (!f) return false
      let ok = true
      eachStmt(f.body, (s) => {
        if (s.k !== 'block') return
        let jumped = false
        for (const x of s.body) {
          if (x.k === 'case' || x.k === 'default') { jumped = false; continue }
          if (jumped && x.k !== 'empty') ok = false
          if (x.k === 'ret' || x.k === 'break' || x.k === 'cont') jumped = true
        }
      })
      return ok
    }
    case 'no-useless-expr': {
      // every expression statement has an effect (an assignment, a call, ++ or --): a computed value is never thrown away
      const f = fnOf(rule.fn)
      if (!f) return false
      const effect = (e: Expr): boolean =>
        e.k === 'assign' || e.k === 'call' || (e.k === 'un' && /^(pre|post)/.test(e.op)) || (e.k === 'comma' && effect(e.l) && effect(e.r)) || (e.k === 'cast' && e.t.k === 'void')
      let ok = true
      eachStmt(f.body, (s) => { if (s.k === 'expr' && !effect(s.e)) ok = false })
      return ok
    }
    case 'loop-progress': {
      const f = fnOf(rule.fn)
      if (!f) return false
      let loops = 0, ok = true
      eachStmt(f.body, (s) => {
        if (s.k !== 'while' && s.k !== 'for' && s.k !== 'dowhile') return
        const c = s.k === 'for' ? s.c : s.c
        if (!c) return
        loops++
        const inCond = new Set<string>()
        eachExpr(c, (e) => { if (e.k === 'id') inCond.add(e.name) })
        const changed = new Set<string>()
        const note = (l: Expr) => { const r = root(l); if (r) changed.add(r) }
        const scanE = (e?: Expr) => eachExpr(e, (x) => { if (x.k === 'assign') note(x.l); if (x.k === 'un' && /^(pre|post)(\+\+|--)$/.test(x.op)) note(x.e) })
        scanE(c)
        if (s.k === 'for') scanE(s.step)
        eachStmt(s.body, (x) => stmtExprs(x).forEach(scanE))
        if (![...inCond].some((n) => changed.has(n))) ok = false
      })
      return loops > 0 && ok
    }
    case 'allocates': {
      if (!fnOf(rule.fn)) return false
      return family(a, rule.fn).some((f) => callsIn(f).some((c) => ALLOCATORS.has(callee(c) ?? '')))
    }
    case 'free-all': {
      // every function of the family that allocates also calls free (the runtime leak check confirms it on the tests)
      if (!fnOf(rule.fn)) return false
      const fam = family(a, rule.fn)
      return fam.some((f) => callsIn(f).some((c) => callee(c) === 'free'))
    }
  }
}

function hasAlloc(e: Expr): boolean {
  let s = false
  eachExpr(e, (x) => { if (x.k === 'call' && ALLOCATORS.has(callee(x) ?? '')) s = true })
  return s
}

/** Locals a function body declares (any block depth). */
function localsOf(fd: FuncDecl) {
  const out: { name: string; isStatic: boolean }[] = []
  eachStmt(fd.body, (s) => { if (s.k === 'decl') out.push(...s.items) })
  return out
}

/**
 * Design comparison of one student function with the reference function of the same name, used by the trace-divergence
 * finder only once the behaviour has already diverged (Phase 6, PHASE6_BUG_FIXES.md B6-15). It reports only what is
 * unambiguous in the parsed program:
 *  - `unreadParam`: a parameter (same position, same parameter count) that the reference uses and the student's body
 *    never mentions at all, so the result cannot depend on it;
 *  - `plainLocal`: a local the reference declares `static` and the student declares under the same name without
 *    `static` (and not as a global), so it starts again on every call.
 */
export function designGaps(src: string, refSrc: string, fn: string): { unreadParam?: string; plainLocal?: string } {
  let stu: Program, ref: Program
  try { stu = parse(src); ref = parse(refSrc) } catch { return {} }
  const s = stu.funcs.get(fn)
  const r = ref.funcs.get(fn)
  if (!s?.body || !r?.body) return {}
  const named = (fd: FuncDecl) => new Set(exprsOf(fd).flatMap((e) => (e.k === 'id' ? [e.name] : [])))
  const out: { unreadParam?: string; plainLocal?: string } = {}
  if (s.params.length === r.params.length) {
    const refNames = named(r)
    const stuNames = named(s)
    const i = r.params.findIndex((p, k) => !!p.name && refNames.has(p.name) && !!s.params[k].name && !stuNames.has(s.params[k].name!))
    if (i >= 0) out.unreadParam = s.params[i].name
  }
  const stuLocals = localsOf(s)
  const globals = new Set(stu.globals.map((g) => g.name))
  const dropped = localsOf(r).find((v) => v.isStatic && !globals.has(v.name) && stuLocals.some((x) => x.name === v.name && !x.isStatic))
  if (dropped) out.plainLocal = dropped.name
  return out
}

/** Plain-language statement of a rule, for the activity page and the coverage report. */
export function describe(rule: Rule): string {
  switch (rule.r) {
    case 'prototype': return `${rule.fn} is declared with a prototype that matches its definition before it is called.`
    case 'signature': return `${rule.fn} has the required return type and parameter types.`
    case 'calls': return `${rule.fn} calls ${rule.callee} instead of repeating its work.`
    case 'recursive': return `${rule.fn} solves the problem with a recursive call.`
    case 'no-loop': return `${rule.fn} uses recursion instead of a loop.`
    case 'all-paths-return': return `${rule.fn} returns a value on every path.`
    case 'no-output': return `${rule.fn} returns its result and prints nothing itself.`
    case 'uses-params': return `${rule.fn} computes its result from all of its parameters.`
    case 'static-local': return `${rule.fn} keeps its value between calls in a static local variable.`
    case 'no-globals': return `${rule.fn} works only with its parameters and locals (no global variable).`
    case 'writes-through': return `${rule.fn} changes the caller’s data through a pointer.`
    case 'no-write-through': return `${rule.fn} only reads through its read-only pointer parameter.`
    case 'const-readonly': return `${rule.fn} marks the pointer parameters it only reads as const.`
    case 'pointer-arith': return `${rule.fn} moves through memory with pointer arithmetic.`
    case 'null-guard': return `${rule.fn} checks a pointer against NULL before using it.`
    case 'alloc-sizeof': return `${rule.fn} sizes every allocation with sizeof.`
    case 'alloc-checked': return `${rule.fn} checks that the allocation succeeded (not NULL).`
    case 'size-param': return `${rule.fn} uses the separate size parameter to stay inside the array.`
    case 'no-sizeof-param': return `${rule.fn} does not use sizeof on an array parameter to count elements.`
    case 'struct-pointer': return `${rule.fn} works on the caller’s struct through a struct pointer (->).`
    case 'callback': return `${rule.fn} calls the function it receives as a parameter.`
    case 'pass-function': return `${rule.caller} passes a function itself (its name) to ${rule.callee}.`
    case 'pass-address': return `${rule.caller} passes an address (&) to ${rule.callee}.`
    case 'uses-result': return `${rule.caller} stores or uses the value ${rule.callee} returns.`
    case 'double-pointer': return `${rule.fn} changes the caller’s pointer through a pointer to a pointer.`
    case 'terminator': return `${rule.fn} relies on the \\0 terminator of the string.`
    case 'no-local-address': return `${rule.fn} never returns the address of a local variable.`
    case 'pointer-init': return `${rule.fn} gives every pointer a valid address before the pointer is used.`
    case 'no-library': return `${rule.fn} does the work itself, without ${rule.names.join(' or ')}.`
    case 'free-all': return `${rule.fn} releases the heap memory it allocates with free.`
    case 'uses-global': return `${rule.fn} works on the global variable that keeps the shared value.`
    case 'no-shadow': return `${rule.fn} declares no inner variable that hides an outer one.`
    case 'no-empty-if': return `${rule.fn} has no if statement whose body is empty (a stray semicolon).`
    case 'no-dead-code': return `${rule.fn} has no statement after a return (every statement can run).`
    case 'no-useless-expr': return `${rule.fn} keeps every value it computes (no calculation whose result is thrown away).`
    case 'loop-progress': return `${rule.fn} changes a variable of each loop condition inside the loop, so the loop can end.`
    case 'allocates': return `${rule.fn} creates the result on the heap.`
    case 'pass-value': return `${rule.caller} passes ${rule.callee} a value, not an address.`
    case 'buffer-fits': return `Every character array in ${rule.fn} has room for the string copied into it plus its \\0 terminator.`
  }
}
