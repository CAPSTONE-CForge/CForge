import type { CType, DeclItem, Expr, FuncDecl, Param, Stmt } from './ast'

export type Tok = { t: 'id' | 'num' | 'str' | 'chr' | 'op' | 'kw' | 'eof'; v: string; line: number; num?: number; f?: boolean }

export class CompileError extends Error {
  code: string
  line: number
  constructor(code: string, msg: string, line: number) {
    super(msg)
    this.code = code
    this.line = line
  }
}

const KW = new Set([
  'int', 'char', 'double', 'float', 'long', 'short', 'unsigned', 'signed', 'void', 'const', 'struct', 'typedef',
  'if', 'else', 'while', 'for', 'do', 'return', 'break', 'continue', 'sizeof', 'switch', 'case', 'default',
  'static', 'NULL', 'bool', 'true', 'false', 'enum', 'union', 'goto', 'register', 'extern', 'volatile', 'inline',
])
const TYPE_KW = new Set(['int', 'char', 'double', 'float', 'long', 'short', 'unsigned', 'signed', 'void', 'const', 'struct', 'bool'])
const OPS = ['<<=', '>>=', '...', '->', '++', '--', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=']
const ESC: Record<string, number> = { n: 10, t: 9, r: 13, '0': 0, '\\': 92, "'": 39, '"': 34, a: 7, b: 8 }

export function lex(src: string): Tok[] {
  const toks: Tok[] = []
  const macros = new Map<string, Tok[]>()
  let i = 0
  let line = 1
  const n = src.length
  const push = (tk: Tok) => {
    if (tk.t === 'id' && macros.has(tk.v)) {
      for (const m of macros.get(tk.v)!) toks.push({ ...m, line: tk.line })
    } else toks.push(tk)
  }
  let lineStart = true
  while (i < n) {
    const ch = src[i]
    if (ch === '\n') { line++; i++; lineStart = true; continue }
    if (ch === ' ' || ch === '\t' || ch === '\r') { i++; continue }
    if (lineStart && ch === '#') {
      let j = i
      while (j < n && src[j] !== '\n') j++
      const text = src.slice(i, j)
      // FR-EXE-03: name the unsupported construct instead of failing later with an unrelated error
      if (/^#\s*include\s*"/.test(text)) throw new CompileError('E_UNSUPPORTED', 'Multiple source files (#include "…") are not supported by the CForge simulator. Keep all your code in this one file.', line)
      if (/^#\s*include\s*<\s*(pthread|threads)\.h\s*>/.test(text)) throw new CompileError('E_UNSUPPORTED', 'Threads are not supported by the CForge simulator. Programs here run on a single thread.', line)
      if (/^#\s*include\s*<\s*stdarg\.h\s*>/.test(text)) throw new CompileError('E_UNSUPPORTED', 'Variadic functions (stdarg.h) are not supported by the CForge simulator. Give the function a fixed list of parameters.', line)
      const m = /^#\s*define\s+([A-Za-z_]\w*)\s+(.*)$/.exec(text)
      if (m) {
        const body = lex(m[2])
        body.pop()
        macros.set(m[1], body)
      } else if (/^#\s*define\s+[A-Za-z_]\w*\s*\(/.test(text)) {
        throw new CompileError('E_UNSUPPORTED', 'Function-like macros are not supported by the CForge simulator. Write a real function instead.', line)
      }
      i = j
      continue
    }
    lineStart = false
    if (ch === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++ }
      i += 2
      continue
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i
      while (j < n && /\w/.test(src[j])) j++
      const w = src.slice(i, j)
      if (w === 'asm' || w === '__asm__' || w === '__asm') throw new CompileError('E_UNSUPPORTED', 'Inline assembly (asm) is not supported by the CForge simulator. Write the operation in C.', line)
      if (/^(pthread|thrd|mtx|cnd)_\w+$/.test(w)) throw new CompileError('E_UNSUPPORTED', `Threads ('${w}') are not supported by the CForge simulator. Programs here run on a single thread.`, line)
      push({ t: KW.has(w) ? 'kw' : 'id', v: w, line })
      i = j
      continue
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      let j = i
      let isF = false
      let val: number
      if (ch === '0' && /[xX]/.test(src[i + 1] ?? '')) {
        j = i + 2
        while (j < n && /[0-9a-fA-F]/.test(src[j])) j++
        val = parseInt(src.slice(i + 2, j), 16)
      } else {
        while (j < n && /[0-9.]/.test(src[j])) { if (src[j] === '.') isF = true; j++ }
        if (/[eE]/.test(src[j] ?? '')) {
          isF = true
          j++
          if (/[+-]/.test(src[j])) j++
          while (j < n && /[0-9]/.test(src[j])) j++
        }
        val = Number(src.slice(i, j))
      }
      while (j < n && /[uUlLfF]/.test(src[j])) { if (/[fF]/.test(src[j])) isF = true; j++ }
      toks.push({ t: 'num', v: src.slice(i, j), num: val, f: isF, line })
      i = j
      continue
    }
    if (ch === "'") {
      let j = i + 1
      let v: number
      if (src[j] === '\\') { v = ESC[src[j + 1]] ?? src.charCodeAt(j + 1); j += 2 } else { v = src.charCodeAt(j); j++ }
      if (src[j] !== "'") throw new CompileError('E_SYNTAX', 'Unterminated character literal', line)
      toks.push({ t: 'chr', v: src.slice(i, j + 1), num: v, line })
      i = j + 1
      continue
    }
    if (ch === '"') {
      let j = i + 1
      let s = ''
      while (j < n && src[j] !== '"') {
        if (src[j] === '\n') throw new CompileError('E_SYNTAX', 'Missing closing " in string literal', line)
        if (src[j] === '\\') { const e = ESC[src[j + 1]]; s += e !== undefined ? String.fromCharCode(e) : src[j + 1]; j += 2 } else { s += src[j]; j++ }
      }
      if (j >= n) throw new CompileError('E_SYNTAX', 'Missing closing " in string literal', line)
      toks.push({ t: 'str', v: s, line })
      i = j + 1
      continue
    }
    const op = OPS.find((o) => src.startsWith(o, i))
    if (op) { toks.push({ t: 'op', v: op, line }); i += op.length; continue }
    if ('+-*/%<>=!~&|^?:;,.()[]{}'.includes(ch)) { toks.push({ t: 'op', v: ch, line }); i++; continue }
    throw new CompileError('E_SYNTAX', `Unexpected character '${ch}'`, line)
  }
  toks.push({ t: 'eof', v: '<end of file>', line })
  return toks
}

const PREC: Record<string, number> = {
  '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7,
  '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10,
}
const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='])

export type Program = {
  funcs: Map<string, FuncDecl>
  structs: Map<string, { name: string; t: CType }[]>
  globals: DeclItem[]
  callSites: { name: string; pos: number; line: number }[]
  exprStmtCalls: { name: string; line: number }[]
  lines: string[]
}

export class Parser {
  toks: Tok[]
  i = 0
  typedefs = new Map<string, CType>()
  structs = new Map<string, { name: string; t: CType }[]>()
  funcs = new Map<string, FuncDecl>()
  globals: DeclItem[] = []
  callSites: { name: string; pos: number; line: number }[] = []
  exprStmtCalls: { name: string; line: number }[] = []

  constructor(src: string) {
    this.toks = lex(src)
  }
  peek(o = 0) { return this.toks[Math.min(this.i + o, this.toks.length - 1)] }
  next() { return this.toks[this.i++] }
  is(v: string, o = 0) { const t = this.peek(o); return (t.t === 'op' || t.t === 'kw') && t.v === v }
  accept(v: string) { if (this.is(v)) { this.i++; return true } return false }
  expect(v: string, what?: string) {
    if (!this.is(v)) {
      const t = this.peek()
      const prevLine = this.toks[Math.max(0, this.i - 1)].line
      const line = v === ';' ? prevLine : t.line
      throw new CompileError('E_SYNTAX', `expected '${v}'${what ? ' ' + what : ''} before '${t.v}'`, line)
    }
    return this.next()
  }
  ident(what = 'identifier') {
    const t = this.peek()
    if (t.t !== 'id') throw new CompileError('E_SYNTAX', `expected ${what} before '${t.v}'`, t.line)
    this.i++
    return t.v
  }
  isTypeStart(o = 0) {
    const t = this.peek(o)
    if (t.t === 'kw' && (TYPE_KW.has(t.v) || t.v === 'static')) return true
    return t.t === 'id' && this.typedefs.has(t.v)
  }

  parseProgram(src: string): Program {
    while (this.peek().t !== 'eof') {
      if (this.accept(';')) continue
      if (this.is('enum') || this.is('union')) throw new CompileError('E_UNSUPPORTED', `'${this.peek().v}' is not supported by the CForge simulator`, this.peek().line)
      if (this.accept('typedef')) {
        const base = this.parseBaseType()
        const d = this.parseDeclarator(base)
        if (!d.name) throw new CompileError('E_SYNTAX', 'typedef needs a name', this.peek().line)
        this.typedefs.set(d.name, d.t)
        this.expect(';')
        continue
      }
      const startPos = this.i
      const isStatic = this.accept('static')
      const base = this.parseBaseType()
      if (this.accept(';')) continue
      const d = this.parseDeclarator(base)
      if (d.t.k === 'fn') {
        const name = d.name!
        const existing = this.funcs.get(name)
        const fd: FuncDecl = existing ?? { name, ret: d.t.ret, params: d.params!, line: d.line, firstPos: startPos }
        if (existing) {
          if (existing.params.length !== d.params!.length && !this.is('{')) {
            /* ignore mismatched duplicate prototypes */
          }
        }
        if (this.is('{')) {
          if (fd.body) throw new CompileError('E_REDEFINED', `redefinition of '${name}'`, d.line)
          fd.params = d.params!
          fd.ret = d.t.ret
          fd.line = d.line
          fd.body = this.parseBlock() as Stmt & { k: 'block' }
        } else {
          this.expect(';', `after the prototype of '${name}'`)
        }
        this.funcs.set(name, fd)
        continue
      }
      // global variables
      const items: DeclItem[] = []
      let cur = d
      for (;;) {
        const init = this.accept('=') ? this.parseInitializer() : undefined
        items.push({ name: cur.name!, t: cur.t, init, line: cur.line, isStatic })
        if (!this.accept(',')) break
        cur = this.parseDeclarator(base)
      }
      this.expect(';')
      this.globals.push(...items)
    }
    return {
      funcs: this.funcs,
      structs: this.structs,
      globals: this.globals,
      callSites: this.callSites,
      exprStmtCalls: this.exprStmtCalls,
      lines: src.split('\n'),
    }
  }

  parseBaseType(): CType {
    let c = false
    let base: CType | null = null
    let sawLong = 0
    let sawUnsigned = false
    for (;;) {
      const t = this.peek()
      if (t.t === 'kw') {
        if (t.v === 'const') { this.i++; c = true; continue }
        if (t.v === 'static' || t.v === 'register' || t.v === 'extern' || t.v === 'volatile' || t.v === 'inline') { this.i++; continue }
        if (t.v === 'unsigned' || t.v === 'signed') { this.i++; sawUnsigned = true; continue }
        if (t.v === 'short') { this.i++; if (!base) base = { k: 'int' }; continue }
        if (t.v === 'long') { this.i++; sawLong++; continue }
        if (!base && (t.v === 'int' || t.v === 'char' || t.v === 'double' || t.v === 'float' || t.v === 'void' || t.v === 'bool')) {
          this.i++
          base = { k: t.v as 'int' }
          continue
        }
        if (!base && t.v === 'struct') {
          this.i++
          let name = this.peek().t === 'id' ? this.ident() : `anon${this.i}`
          if (this.is('{')) {
            this.i++
            const fields: { name: string; t: CType }[] = []
            while (!this.accept('}')) {
              const fb = this.parseBaseType()
              do {
                const fd = this.parseDeclarator(fb)
                if (this.is(':')) throw new CompileError('E_UNSUPPORTED', `Bit-fields ('${fd.name} : width') are not supported by the CForge simulator. Use an ordinary int field.`, this.peek().line)
                fields.push({ name: fd.name!, t: fd.t })
              } while (this.accept(','))
              this.expect(';', 'after struct field')
            }
            this.structs.set(name, fields)
          }
          base = { k: 'struct', name }
          continue
        }
      }
      if (!base && t.t === 'id' && this.typedefs.has(t.v) && !sawLong && !sawUnsigned) {
        this.i++
        base = { ...this.typedefs.get(t.v)! }
        continue
      }
      break
    }
    if (!base) {
      if (sawLong) base = { k: 'long' }
      else if (sawUnsigned) base = { k: 'int' }
      else throw new CompileError('E_SYNTAX', `unknown type name '${this.peek().v}'`, this.peek().line)
    }
    if (sawLong && base.k === 'int') base = { k: 'long' }
    if (sawLong && base.k === 'double') base = { k: 'double' }
    return c ? { ...base, c: true } : base
  }

  parseDeclarator(base: CType, abstract = false): { name?: string; t: CType; params?: Param[]; line: number } {
    let t = base
    const line = this.peek().line
    while (this.accept('*')) {
      let c = false
      while (this.is('const')) { this.i++; c = true }
      t = { k: 'ptr', to: t, c }
    }
    if (this.is('(') && this.is('*', 1)) {
      this.i += 2
      let name: string | undefined
      if (this.peek().t === 'id') name = this.ident()
      this.expect(')')
      this.expect('(')
      const params = this.parseParams()
      return { name, t: { k: 'ptr', to: { k: 'fn', ret: t, params: params.map((p) => p.t) } }, line }
    }
    let name: string | undefined
    if (this.peek().t === 'id') name = this.ident()
    else if (!abstract) throw new CompileError('E_SYNTAX', `expected a name before '${this.peek().v}'`, this.peek().line)
    if (this.is('(')) {
      this.i++
      const params = this.parseParams()
      return { name, t: { k: 'fn', ret: t, params: params.map((p) => p.t) }, params, line }
    }
    const dims: number[] = []
    while (this.accept('[')) {
      if (this.accept(']')) { dims.push(-1); continue }
      const e = this.parseAssign()
      dims.push(constEval(e, this))
      this.expect(']')
    }
    for (let k = dims.length - 1; k >= 0; k--) t = { k: 'arr', of: t, n: dims[k] }
    return { name, t, line }
  }

  parseParams(): Param[] {
    const ps: Param[] = []
    if (this.accept(')')) return ps
    if (this.is('void') && this.is(')', 1)) { this.i += 2; return ps }
    do {
      if (this.is('...')) throw new CompileError('E_UNSUPPORTED', 'Variadic functions (a parameter list ending in ...) are not supported by the CForge simulator. Give the function a fixed list of parameters.', this.peek().line)
      const b = this.parseBaseType()
      const d = this.parseDeclarator(b, true)
      let t = d.t
      if (t.k === 'arr') t = { k: 'ptr', to: t.of }
      if (t.k === 'fn') t = { k: 'ptr', to: t }
      ps.push({ name: d.name, t })
    } while (this.accept(','))
    this.expect(')', 'to close the parameter list')
    return ps
  }

  parseBlock(): Stmt {
    const line = this.expect('{').line
    const body: Stmt[] = []
    while (!this.is('}')) {
      if (this.peek().t === 'eof') throw new CompileError('E_SYNTAX', "expected '}' at end of input (missing closing brace)", this.peek().line)
      body.push(this.parseStmt())
    }
    const endLine = this.next().line
    return { k: 'block', body, line, endLine }
  }

  parseStmt(): Stmt {
    const t = this.peek()
    const line = t.line
    if (this.is('{')) return this.parseBlock()
    if (this.accept(';')) return { k: 'empty', line }
    if (this.accept('if')) {
      this.expect('(')
      const c = this.parseExpr()
      this.expect(')')
      const a = this.parseStmt()
      const b = this.accept('else') ? this.parseStmt() : undefined
      return { k: 'if', c, a, b, line }
    }
    if (this.accept('while')) {
      this.expect('(')
      const c = this.parseExpr()
      this.expect(')')
      return { k: 'while', c, body: this.parseStmt(), line }
    }
    if (this.accept('do')) {
      const body = this.parseStmt()
      this.expect('while')
      this.expect('(')
      const c = this.parseExpr()
      this.expect(')')
      this.expect(';')
      return { k: 'dowhile', c, body, line }
    }
    if (this.accept('for')) {
      this.expect('(')
      let init: Stmt | undefined
      if (this.accept(';')) init = undefined
      else if (this.isTypeStart()) init = this.parseDecl()
      else { init = { k: 'expr', e: this.parseExpr(), line }; this.expect(';') }
      const c = this.is(';') ? undefined : this.parseExpr()
      this.expect(';')
      const step = this.is(')') ? undefined : this.parseExpr()
      this.expect(')')
      return { k: 'for', init, c, step, body: this.parseStmt(), line }
    }
    if (this.accept('return')) {
      const e = this.is(';') ? undefined : this.parseExpr()
      this.expect(';')
      return { k: 'ret', e, line }
    }
    if (this.accept('break')) { this.expect(';'); return { k: 'break', line } }
    if (this.accept('continue')) { this.expect(';'); return { k: 'cont', line } }
    if (this.accept('switch')) {
      this.expect('(')
      const e = this.parseExpr()
      this.expect(')')
      return { k: 'switch', e, body: this.parseStmt(), line }
    }
    if (this.accept('case')) {
      const v = this.parseTernary()
      this.expect(':')
      return { k: 'case', v, line }
    }
    if (this.accept('default')) { this.expect(':'); return { k: 'default', line } }
    if (this.isTypeStart()) return this.parseDecl()
    if (t.t === 'id' && this.is(':', 1)) throw new CompileError('E_UNSUPPORTED', 'labels and goto are not supported', line)
    const e = this.parseExpr()
    if (e.k === 'call' && e.f.k === 'id') this.exprStmtCalls.push({ name: e.f.name, line: e.line })
    this.expect(';', 'at the end of the statement')
    return { k: 'expr', e, line }
  }

  parseDecl(): Stmt {
    const line = this.peek().line
    const isStatic = this.accept('static')
    const base = this.parseBaseType()
    if (this.accept(';')) return { k: 'empty', line }
    const items: DeclItem[] = []
    do {
      const d = this.parseDeclarator(base)
      if (d.t.k === 'fn') throw new CompileError('E_NESTED_FN', `function '${d.name}' cannot be declared or defined inside another function`, d.line)
      const init = this.accept('=') ? this.parseInitializer() : undefined
      items.push({ name: d.name!, t: d.t, init, line: d.line, isStatic })
    } while (this.accept(','))
    this.expect(';', 'at the end of the declaration')
    return { k: 'decl', items, line }
  }

  parseInitializer(): Expr {
    if (this.is('{')) {
      const line = this.next().line
      const items: { field?: string; e: Expr }[] = []
      while (!this.accept('}')) {
        let field: string | undefined
        if (this.is('.') && this.peek(1).t === 'id' && this.is('=', 2)) { this.i++; field = this.ident(); this.i++ }
        items.push({ field, e: this.parseInitializer() })
        if (!this.accept(',')) { this.expect('}'); break }
      }
      return { k: 'init', items, line }
    }
    return this.parseAssign()
  }

  parseExpr(): Expr {
    let e = this.parseAssign()
    while (this.is(',')) { const line = this.next().line; e = { k: 'comma', l: e, r: this.parseAssign(), line } }
    return e
  }
  parseAssign(): Expr {
    const l = this.parseTernary()
    const t = this.peek()
    if (t.t === 'op' && ASSIGN.has(t.v)) {
      this.i++
      return { k: 'assign', op: t.v, l, r: this.parseAssign(), line: t.line }
    }
    return l
  }
  parseTernary(): Expr {
    const c = this.parseBin(1)
    if (this.is('?')) {
      const line = this.next().line
      const a = this.parseExpr()
      this.expect(':')
      return { k: 'tern', c, a, b: this.parseTernary(), line }
    }
    return c
  }
  parseBin(min: number): Expr {
    let l = this.parseUnary()
    for (;;) {
      const t = this.peek()
      const p = t.t === 'op' ? PREC[t.v] : undefined
      if (p === undefined || p < min) return l
      this.i++
      const r = this.parseBin(p + 1)
      l = { k: 'bin', op: t.v, l, r, line: t.line }
    }
  }
  parseTypeName(): CType {
    const b = this.parseBaseType()
    return this.parseDeclarator(b, true).t
  }
  parseUnary(): Expr {
    const t = this.peek()
    const line = t.line
    if (t.t === 'op') {
      if (t.v === '++' || t.v === '--') { this.i++; return { k: 'un', op: 'pre' + t.v, e: this.parseUnary(), line } }
      if (['-', '+', '!', '~', '*', '&'].includes(t.v)) { this.i++; return { k: 'un', op: t.v, e: this.parseUnary(), line } }
      if (t.v === '(' && this.isTypeStart(1)) {
        this.i++
        const ty = this.parseTypeName()
        this.expect(')')
        if (this.is('{')) throw new CompileError('E_UNSUPPORTED', 'compound literals are not supported', line)
        return { k: 'cast', t: ty, e: this.parseUnary(), line }
      }
    }
    if (this.accept('sizeof')) {
      if (this.is('(') && this.isTypeStart(1)) {
        this.i++
        const ty = this.parseTypeName()
        this.expect(')')
        return { k: 'sizeofT', t: ty, line }
      }
      return { k: 'sizeofE', e: this.parseUnary(), line }
    }
    return this.parsePostfix()
  }
  parsePostfix(): Expr {
    let e = this.parsePrimary()
    for (;;) {
      const t = this.peek()
      if (this.is('[')) { this.i++; const i = this.parseExpr(); this.expect(']'); e = { k: 'idx', a: e, i, line: t.line }; continue }
      if (this.is('(')) {
        const pos = this.i
        this.i++
        const args: Expr[] = []
        if (!this.accept(')')) {
          do args.push(this.parseAssign())
          while (this.accept(','))
          this.expect(')', 'to close the function call')
        }
        if (e.k === 'id') this.callSites.push({ name: e.name, pos, line: t.line })
        e = { k: 'call', f: e, args, line: t.line }
        continue
      }
      if (this.is('.') || this.is('->')) { const arrow = this.next().v === '->'; e = { k: 'mem', e, name: this.ident('member name'), arrow, line: t.line }; continue }
      if (this.is('++') || this.is('--')) { this.i++; e = { k: 'un', op: 'post' + t.v, e, line: t.line }; continue }
      return e
    }
  }
  parsePrimary(): Expr {
    const t = this.next()
    const line = t.line
    if (t.t === 'num') return { k: 'num', v: t.num!, f: !!t.f, line }
    if (t.t === 'chr') return { k: 'chr', v: t.num!, line }
    if (t.t === 'str') {
      let s = t.v
      while (this.peek().t === 'str') s += this.next().v
      return { k: 'str', v: s, line }
    }
    if (t.t === 'id') return { k: 'id', name: t.v, line }
    if (t.t === 'kw' && t.v === 'NULL') return { k: 'null', line }
    if (t.t === 'kw' && (t.v === 'true' || t.v === 'false')) return { k: 'num', v: t.v === 'true' ? 1 : 0, f: false, line }
    if (t.t === 'op' && t.v === '(') { const e = this.parseExpr(); this.expect(')'); return e }
    this.i--
    throw new CompileError('E_SYNTAX', `expected an expression before '${t.v}'`, line)
  }
}

export function constEval(e: Expr, p: Parser): number {
  switch (e.k) {
    case 'num': case 'chr': return e.v
    case 'bin': {
      const a = constEval(e.l, p), b = constEval(e.r, p)
      switch (e.op) { case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return Math.trunc(a / b); case '%': return a % b }
      break
    }
    case 'un': if (e.op === '-') return -constEval(e.e, p); break
    case 'sizeofT': return sizeOfStatic(e.t, p.structs)
  }
  throw new CompileError('E_VLA', 'array size must be a constant number in this simulator (variable-length arrays are not supported)', e.line)
}

export function sizeOfStatic(t: CType, structs: Map<string, { name: string; t: CType }[]>): number {
  switch (t.k) {
    case 'char': case 'bool': return 1
    case 'int': case 'float': return 4
    case 'long': case 'double': case 'ptr': return 8
    case 'arr': return Math.max(0, t.n) * sizeOfStatic(t.of, structs)
    case 'struct': {
      const f = structs.get(t.name)
      if (!f) return 0
      let off = 0, maxA = 1
      for (const fl of f) { const a = alignStatic(fl.t, structs); maxA = Math.max(maxA, a); off = Math.ceil(off / a) * a + sizeOfStatic(fl.t, structs) }
      return Math.ceil(off / maxA) * maxA
    }
    default: return 1
  }
}
export function alignStatic(t: CType, structs: Map<string, { name: string; t: CType }[]>): number {
  if (t.k === 'arr') return alignStatic(t.of, structs)
  if (t.k === 'struct') { let m = 1; for (const f of structs.get(t.name) ?? []) m = Math.max(m, alignStatic(f.t, structs)); return m }
  return Math.min(8, Math.max(1, sizeOfStatic(t, structs)))
}

export function parse(src: string): Program {
  const p = new Parser(src)
  return p.parseProgram(src)
}
