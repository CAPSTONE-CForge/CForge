// Step explanations for the visualizer and its voice-over. For every executed step they say what the line does,
// why such a line is used, how it works in memory, and how it changes the program — with this run's real values.
// Rule-based and deterministic: they explain the concept and what happened, never what the student should have written.
import type { DeclItem, Expr, Stmt } from './ast'

export type StepExplanation = { what: string; why: string; how: string; effect: string }

/** What the interpreter knows about a variable right after the step. `value` is in words ("5", "NULL", "the address of b"). */
export type VarInfo = {
  type: string
  size: number
  where: 'stack' | 'global'
  value: string
  isPtr: boolean
  isArr: boolean
  isStruct: boolean
  /** For a pointer that holds a valid address: what it points to ("b", "a[0]", "heap block #1[0]"). */
  pointsTo?: string
  /** Pointers: the size and type of one pointed-to element; arrays: of one element. */
  elemSize?: number
  elemType?: string
  arrLen?: number
}

export type StepFacts = {
  kind: 'stmt' | 'cond' | 'return' | 'enter' | 'end' | 'error'
  stmt?: Stmt
  /** The function running this step, and the function that called it. */
  fn: string
  caller?: string
  cond?: boolean
  /** Loops: which pass the condition is checked for (1 = before the first pass). */
  pass?: number
  switchVal?: string
  switchMatch?: 'case' | 'default' | 'none'
  /** Value of a variable before the step ran: by name as seen from this step's function, or in the newest frame of `owner`. */
  before: (name: string, owner?: string) => string | undefined
  after: (name: string) => VarInfo | undefined
  /** Names of the variables visible in this step's function (to find what a call changed). */
  visible: string[]
  writes: { target: string; value: string; owner: string }[]
  printed: string
  heap: { op: string; size?: number; block: string }[]
  inputs: { target: string; value: string }[]
  /** A function that returned to this step's line, with the value it gave back. */
  returned?: { fn: string; value?: string }
  retVal?: string
  params?: { name: string; value: string; isPtr: boolean; pointsTo?: string }[]
  error?: string
  leaks?: number
  src: (e: Expr) => string
}

const LIB_OUT = new Set(['printf', 'puts', 'putchar'])
const LIB_ALLOC = new Set(['malloc', 'calloc', 'realloc'])
const q = (code: string) => `“${code}”`
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const ordinal = (n: number) => (n === 1 ? 'first' : n === 2 ? 'second' : n === 3 ? 'third' : `${n}th`)
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

/** A value as words: "&b" and "0x7ffd… (&b)" become "the address of b", garbage becomes "an unknown (garbage) value". */
export function words(v: string | undefined): string {
  if (v === undefined) return 'an unknown value'
  if (v === '?' || v.startsWith('? ')) return 'an unknown (garbage) value'
  const addr = /^0x[0-9a-f]+ \(&(.+)\)$/i.exec(v)
  if (addr) return `the address of ${addr[1]}`
  if (v.startsWith('&')) return `the address of ${v.slice(1)}`
  return v
}

const unwrapCast = (e: Expr): Expr => (e.k === 'cast' ? unwrapCast(e.e) : e)
const callName = (e?: Expr) => { const x = e && unwrapCast(e); return x?.k === 'call' && x.f.k === 'id' ? x.f.name : undefined }
const isNullish = (e: Expr) => { const x = unwrapCast(e); return x.k === 'null' || (x.k === 'num' && x.v === 0) }

/** Variable names an expression reads (not the names of called functions). */
function ids(e: Expr | undefined, out = new Set<string>()): Set<string> {
  if (!e) return out
  switch (e.k) {
    case 'id': out.add(e.name); break
    case 'bin': case 'assign': case 'comma': ids(e.l, out); ids(e.r, out); break
    case 'un': case 'cast': case 'sizeofE': ids(e.e, out); break
    case 'mem': ids(e.e, out); break
    case 'tern': ids(e.c, out); ids(e.a, out); ids(e.b, out); break
    case 'call': if (e.f.k !== 'id') ids(e.f, out); e.args.forEach((a) => ids(a, out)); break
    case 'idx': ids(e.a, out); ids(e.i, out); break
    case 'init': e.items.forEach((i) => ids(i.e, out)); break
  }
  return out
}

export class Explainer {
  f: StepFacts
  constructor(f: StepFacts) { this.f = f }

  /** "x is 3 and n is 5" for the plain variables an expression reads (arrays and structs are left out). */
  vals(e: Expr | undefined, now = false) {
    const parts: string[] = []
    for (const n of ids(e)) {
      const info = this.f.after(n)
      if (!info || info.isArr || info.isStruct) continue
      const v = now ? info.value : this.f.before(n)
      if (v === undefined) continue
      parts.push(v === '?' || v.startsWith('? ') ? `${n} has no value yet` : `${n} is ${words(v)}`)
    }
    return list(parts.slice(0, 4))
  }
  code(e: Expr) { return this.f.src(e) }
  /** A string literal as its text (without the quotes C needs around it). */
  text(e: Expr | undefined) { return e ? this.code(e).replace(/^"|"$/g, '') : '' }

  explain(): StepExplanation {
    const f = this.f
    switch (f.kind) {
      case 'enter': return this.enter()
      case 'end': return this.end()
      case 'error': return this.error()
      case 'return': return this.ret()
      case 'cond': return this.cond()
      default:
        if (f.stmt?.k === 'decl') return this.decl(f.stmt.items)
        if (f.stmt?.k === 'expr') return this.expr(f.stmt.e)
        return { what: 'This line runs.', why: '', how: '', effect: this.changes() || 'No memory changed.' }
    }
  }

  // ---- declarations
  decl(items: DeclItem[]): StepExplanation {
    const parts = items.map((it) => this.declItem(it))
    if (parts.length === 1) return parts[0]
    const f = this.f
    const sizes = items.map((i) => `${f.after(i.name)?.size ?? '?'} for ${i.name}`)
    const global = f.after(items[0].name)?.where === 'global'
    return {
      what: `This line creates ${plural(items.length, 'variable')} at once: ${list(items.map((i) => (i.init ? `${i.name} with the starting value ${q(this.initCode(i.init))}` : `${i.name} without a starting value`)))}.`,
      why: [...new Set(parts.map((p) => p.why))].join(' '),
      how: `C reserves memory for each of them ${global ? 'in the global area' : `in the stack frame of ${f.fn}()`} (bytes: ${list(sizes)}), evaluates each starting value and copies it into its variable.`,
      effect: parts.map((p) => p.effect).join(' '),
    }
  }

  /** An initializer as code; a list in braces shows its values. */
  initCode(init: Expr) { return init.k === 'init' ? `{${init.items.map((i) => this.code(i.e)).join(', ')}}` : this.code(init) }

  declItem(it: DeclItem): StepExplanation {
    const f = this.f
    const v = f.after(it.name)
    const name = it.name
    const init = it.init
    const initCode = init ? this.initCode(init) : ''
    const callee = callName(init)
    const alloc = callee && LIB_ALLOC.has(callee) ? callee : undefined
    const userCall = callee && !alloc && f.returned?.fn === callee ? callee : undefined
    const type = v?.type ?? 'value'
    const place = v?.where === 'global'
      ? `C reserves ${plural(v.size, 'byte')} for ${name} in the global area, which exists for the whole run of the program.`
      : `C reserves ${plural(v?.size ?? 0, 'byte')} for ${name} in the stack frame of ${f.fn}().`

    let what: string, why: string, how: string, effect: string
    if (v?.isPtr) {
      const target = !init ? '' : alloc ? `the address of a new block of heap memory from ${alloc}()`
        : unwrapCast(init).k === 'un' && (unwrapCast(init) as Expr & { k: 'un' }).op === '&' ? `the address of ${this.code((unwrapCast(init) as Expr & { k: 'un' }).e)}`
        : isNullish(init) ? 'NULL, which means it points to nothing yet'
        : init.k === 'id' && f.after(init.name)?.isArr ? `the address of ${init.name}[0], the first element of ${init.name}`
        : `the address given by ${q(initCode)}`
      what = init ? `This line creates the pointer ${name} (${type}) and stores in it ${target}.` : `This line creates the pointer ${name} (${type}) without giving it an address yet.`
      why = alloc
        ? 'Heap memory is used when the amount of memory is only known while the program runs, or when the data must stay after the function that created it has returned.'
        : 'A pointer stores a memory address instead of an ordinary value, so the program can reach another variable through it, for example to let a function change a variable that belongs to its caller.'
      how = `${place} ${alloc ? `${alloc}() finds a free block of ${f.heap.find((h) => h.op === alloc)?.size ?? 'the requested number of'} bytes on the heap and returns its address, which is copied into ${name}.` : init ? `The expression ${q(initCode)} is evaluated to an address, and that address is copied into ${name}.` : `Until it is assigned, ${name} holds a leftover (garbage) address.`}`
      effect = v.pointsTo
        ? `${name} now points to ${v.pointsTo}. The arrow in the memory view shows this link, and *${name} now means “the value stored in ${v.pointsTo}”.${alloc ? ' This block must be released with free() when it is no longer needed.' : ''}`
        : v.value === 'NULL' ? `${name} is NULL. Following it with *${name} before giving it a real address would be an error.`
        : `${name} holds a garbage address. It must be given a real address before *${name} is used.`
    } else if (v?.isArr) {
      what = `This line creates the array ${name}: ${plural(v.arrLen ?? 0, `${v.elemType} value`)} stored side by side${init ? `, filled from ${q(initCode)}` : ''}.`
      why = 'An array keeps many values of the same type under one name, so a loop can process them one by one through their index.'
      how = `${place.replace(/\.$/, '')}: ${v.arrLen} elements of ${plural(v.elemSize ?? 0, 'byte')} each, from ${name}[0] to ${name}[${(v.arrLen ?? 1) - 1}].${init ? ' Each value in the list is copied into the next element.' : v.where === 'global' ? ' Global arrays start filled with zeros.' : ' Without a list, the elements hold leftover (garbage) values until they are assigned.'}`
      effect = `${name} now exists in memory; ${name}[i] reaches element i, and ${name} on its own stands for the address of ${name}[0].`
    } else if (v?.isStruct) {
      what = `This line creates the struct variable ${name} of type ${type}${init ? `, filled from ${q(initCode)}` : ''}.`
      why = 'A struct groups related values (its fields) under one name, so they can be stored and passed around together.'
      how = `${place} The fields are stored one after another inside that space.`
      effect = `${name} now exists; each field is reached with ${name}.field.`
    } else {
      what = it.isStatic ? `This line sets up the static variable ${name} (${type}). It is created and given its starting value${init ? ` ${q(initCode)}` : ' 0'} only once, the first time ${f.fn}() runs; later calls skip this and keep its current value.`
        : !init ? `This line creates the variable ${name} of type ${type} without a starting value.`
        : userCall ? `This line creates the variable ${name} (${type}) and stores in it the value returned by ${userCall}().`
        : `This line creates the variable ${name} of type ${type} and gives it the starting value ${q(initCode)}.`
      why = it.isStatic ? 'static keeps the variable alive between calls of the function, so it remembers its value.'
        : userCall ? 'Storing what a function returns keeps the result, so later lines can use it.'
        : 'A variable gives a value a name and a place in memory, so later lines can read it and change it.'
      const vals = init ? this.vals(init) : ''
      how = `${place} ${!init ? (v?.where === 'global' ? 'Global variables start at 0.' : `Until a value is assigned, that memory holds leftover data (garbage), so reading ${name} now would give an unpredictable result.`)
        : userCall ? `First ${userCall}() runs to the end; the value it returns${f.returned?.value ? `, ${f.returned.value},` : ''} is then copied into ${name}.`
        : `The expression ${q(initCode)} is evaluated${vals ? ` (${vals})` : ''} and the result is copied into that memory.`}`
      effect = v && v.value !== '?' ? `${name} now holds ${words(v.value)}.` : `${name} exists but has no value yet.`
    }
    return { what, why, how, effect }
  }

  // ---- expression statements
  expr(e: Expr): StepExplanation {
    if (e.k === 'assign') return this.assign(e)
    if (e.k === 'un' && /^(pre|post)(\+\+|--)$/.test(e.op)) return this.incDec(e)
    if (e.k === 'call') return this.call(e)
    if (e.k === 'comma') {
      const a = this.expr(e.l), b = this.expr(e.r)
      return { what: `${a.what} Then: ${b.what}`, why: a.why, how: `${a.how} ${b.how}`, effect: this.changes() || b.effect }
    }
    return { what: `This line evaluates ${q(this.code(e))}.`, why: '', how: this.vals(e) ? `Here ${this.vals(e)}.` : '', effect: this.changes() || 'The result is not stored anywhere, so this line has no lasting effect.' }
  }

  /** "x changed from 1 to 2", from what this step wrote. */
  changes(): string {
    const f = this.f
    const out: string[] = []
    for (const w of f.writes.slice(-4)) {
      const old = f.before(w.target, w.owner)
      const now = words(w.value)
      const owner = w.owner && w.owner !== f.fn && w.owner !== 'global' && w.owner !== 'heap' ? ` (a variable of ${w.owner}())` : ''
      out.push(old !== undefined && words(old) !== now ? `${w.target}${owner} changed from ${words(old)} to ${now}` : `${w.target}${owner} now holds ${now}`)
    }
    return out.length ? `${list(out)}.` : ''
  }

  assign(e: Expr & { k: 'assign' }): StepExplanation {
    const f = this.f
    const l = e.l, r = e.r
    const lc = this.code(l), rc = this.code(r)
    const callee = callName(r)
    const alloc = callee && LIB_ALLOC.has(callee) ? callee : undefined
    const userCall = callee && !alloc && f.returned?.fn === callee ? callee : undefined
    const w = f.writes[f.writes.length - 1]
    const newVal = w ? words(w.value) : undefined
    const vals = this.vals(r)
    const evalFirst = userCall
      ? `First ${userCall}() runs to the end and returns ${f.returned?.value ?? 'its result'}.`
      : `The right side, ${q(rc)}, is evaluated first${vals ? ` (${vals})` : ''}${newVal && e.op === '=' ? `, giving ${newVal}` : ''}.`
    let what: string, why: string, how: string, effect = this.changes() || 'No memory changed.'

    if (e.op !== '=') {
      const sym = e.op.slice(0, -1)
      what = `This line updates ${lc}: its new value is ${lc} ${sym} ${rc}. It is short for ${q(`${lc} = ${lc} ${sym} ${rc}`)}.`
      why = 'A compound assignment changes a variable based on its own current value, which is how counters, totals and products are built up.'
      how = `C reads the current value of ${lc}${f.before(lc) !== undefined ? ` (${words(f.before(lc))})` : ''}, combines it with ${q(rc)}${vals ? ` (${vals})` : ''} using ${sym}, and stores the result back into ${lc}.`
      return { what, why, how, effect }
    }
    const lt = unwrapCast(l)
    if (lt.k === 'un' && lt.op === '*') {
      const p = this.code(lt.e)
      const target = w?.target ?? (lt.e.k === 'id' ? f.after(lt.e.name)?.pointsTo : undefined) ?? 'the pointed-to memory'
      what = `This line stores ${q(rc)} in the variable that ${p} points to, ${target}, and not in ${p} itself.`
      why = 'Writing through a pointer is how code changes a variable it cannot name directly, for example a function changing a variable that belongs to its caller.'
      how = `${evalFirst} ${p} holds the address of ${target}; the * operator follows that address, and the value is written into ${target}.`
      effect = `${this.changes() || `${target} was written.`} ${p} itself still holds the same address.`
    } else if (lt.k === 'id' && f.after(lt.name)?.isPtr) {
      const info = f.after(lt.name)!
      const to = alloc ? `a new block of heap memory from ${alloc}()` : isNullish(r) ? 'nothing (NULL)' : info.pointsTo ?? `the address in ${q(rc)}`
      what = `This line makes the pointer ${lc} point to ${to}.`
      why = `Changing a pointer changes which memory later uses of *${lc} read and write. The values it pointed to before stay as they were.`
      how = alloc ? `${alloc}() reserves a block on the heap and returns its address, which is copied into ${lc}.` : `${evalFirst} The resulting address is copied into ${lc}.`
      effect = info.pointsTo ? `${lc} now points to ${info.pointsTo}, as the arrow in the memory view shows.` : info.value === 'NULL' ? `${lc} is now NULL: it points to nothing, so *${lc} must not be used until it gets a real address.` : effect
    } else if (lt.k === 'idx') {
      const arr = this.code(lt.a)
      const idx = /\[(\d+)\]$/.exec(w?.target ?? '')?.[1] ?? this.code(lt.i)
      const es = lt.a.k === 'id' ? f.after(lt.a.name)?.elemSize : undefined
      what = `This line stores ${q(rc)} in element ${idx} of ${arr}${lt.i.k !== 'num' ? ` (the index ${q(this.code(lt.i))} is ${idx} right now)` : ''}.`
      why = 'Indexing picks one element of an array, so each element can be stored and changed on its own, often inside a loop.'
      how = `${evalFirst} ${arr}[${idx}] means: start at ${arr}[0] and move ${idx} element${idx === '1' ? '' : 's'} forward${es ? ` (${idx} × ${es} bytes)` : ''}, then write the value there.`
    } else if (lt.k === 'mem') {
      const obj = this.code(lt.e)
      what = lt.arrow ? `This line stores ${q(rc)} in the field ${lt.name} of the struct that ${obj} points to.` : `This line stores ${q(rc)} in the field ${lt.name} of ${obj}.`
      why = lt.arrow ? 'The arrow operator -> reaches a field through a pointer, which is how functions and linked structures change structs they only have the address of.' : 'Fields let one struct variable hold several related values, each changed on its own.'
      how = `${evalFirst} ${lt.arrow ? `${obj}->${lt.name} is short for (*${obj}).${lt.name}: C follows the pointer to the struct, then picks the field ${lt.name}.` : `The value is written into the field ${lt.name} inside ${obj}.`}`
      effect = `${lc} now holds ${newVal ?? 'the new value'}.${lt.arrow ? ` ${obj} itself still points to the same struct.` : ''}`
    } else {
      const old = f.before(lc)
      what = userCall ? `This line calls ${userCall}() and stores the value it returns in ${lc}.` : r.k === 'num' || r.k === 'chr' ? `This line sets ${lc} to ${rc}.` : `This line stores the value of ${q(rc)} in ${lc}.`
      why = userCall ? 'Storing what a function returns keeps the result, so later lines can use it.' : `Assignment updates a variable, so every later line that reads ${lc} sees the new value.`
      how = `${evalFirst} The result is then copied into ${lc}${old !== undefined ? `, replacing ${words(old)}` : ''}.`
    }
    return { what, why, how, effect }
  }

  incDec(e: Expr & { k: 'un' }): StepExplanation {
    const f = this.f
    const up = e.op.endsWith('++')
    const x = this.code(e.e)
    const info = e.e.k === 'id' ? f.after(e.e.name) : undefined
    if (info?.isPtr) {
      return {
        what: `This line moves the pointer ${x} ${up ? 'forward' : 'back'} by one element.`,
        why: 'Stepping a pointer is a common way to walk through an array, one element at a time.',
        how: `Pointer arithmetic moves by the size of what the pointer points to: ${up ? '+' : '-'}1 means ${plural(info.elemSize ?? 1, 'byte')}, the size of one ${info.elemType ?? 'element'}.`,
        effect: info.pointsTo ? `${x} now points to ${info.pointsTo}.` : `${x} no longer points to a valid element; using *${x} now would be an error.`,
      }
    }
    const old = f.before(x)
    return {
      what: `This line ${up ? 'increases' : 'decreases'} ${x} by 1.`,
      why: 'Adding or subtracting 1 is the usual way to count, or to move an index to the next position.',
      how: `${x}${up ? '++' : '--'} reads ${x}${old !== undefined ? ` (${words(old)})` : ''}, ${up ? 'adds' : 'subtracts'} 1 and stores the result back into ${x}. On a line by itself, ${x}${up ? '++' : '--'} and ${up ? '++' : '--'}${x} do the same thing.`,
      effect: this.changes() || `${x} changed.`,
    }
  }

  call(e: Expr & { k: 'call' }): StepExplanation {
    const f = this.f
    const name = e.f.k === 'id' ? e.f.name : this.code(e.f)
    const args = e.args
    const argCodes = args.map((a) => this.code(a))
    if (LIB_OUT.has(name)) {
      const printed = f.printed.replace(/\n$/, '')
      const fmt = name === 'printf' && args[0]?.k === 'str' ? args[0].v : undefined
      const convs = fmt ? (fmt.match(/%[-+ #0-9.]*[a-zA-Z]/g) ?? []).filter((c) => c !== '%%') : []
      const argVals = args.slice(1).map((a) => { const vs = this.vals(a); return a.k === 'id' || !vs ? q(this.code(a)) + (vs && a.k === 'id' ? ` is ${words(f.before(a.name))}` : '') : `${q(this.code(a))} (${vs})` })
      return {
        what: 'This line prints text to the console output.',
        why: 'Printing shows the results of the program, so the user (and you) can see what it computed.',
        how: name === 'printf'
          ? `printf reads the format string ${q(this.text(args[0]))}. ${convs.length ? `Each conversion (${list(convs)}) is replaced, in order, by the value of the next argument: ${list(argVals)}.` : 'It has no conversions, so the text is printed as it is written.'}${fmt?.includes('\n') ? ' The \\n starts a new line.' : ''}`
          : name === 'puts' ? `puts prints the string ${q(argCodes[0] ?? '')} and then starts a new line.` : `putchar prints the single character ${q(argCodes[0] ?? '')}.`,
        effect: printed ? `The console now shows ${q(printed)}.` : 'Nothing visible was printed.',
      }
    }
    if (name === 'scanf') {
      const targets = argCodes.slice(1).map((c) => c.replace(/^&/, ''))
      return {
        what: `This line reads ${plural(targets.length, 'value')} from the input and stores ${targets.length === 1 ? 'it' : 'them'} in ${list(targets)}.`,
        why: 'scanf receives the address of each variable (&x) because it must write into variables that belong to the caller. C passes arguments by value, so a plain x would only give scanf a copy.',
        how: `scanf reads the input text, converts it as the format ${q(this.text(args[0]))} says, and writes each value to the address it received.`,
        effect: f.inputs.length ? `${list(f.inputs.map((i) => `${i.target} now holds ${i.value}`))}.` : 'No input was left to read, so nothing was stored.',
      }
    }
    if (name === 'free') {
      const p = argCodes[0] ?? 'the pointer'
      const block = f.heap.find((h) => h.op === 'free')?.block
      return {
        what: `This line releases the heap memory that ${p} points to.`,
        why: 'Heap memory is never released automatically. free gives it back, so a program that keeps running does not leak memory.',
        how: block ? `free receives the address stored in ${p} and marks heap block ${block} as free. It does not change ${p} itself.` : `${p} is NULL, and free(NULL) does nothing.`,
        effect: block ? `Block ${block} is released. ${p} still holds the old address, so it is now a dangling pointer: reading, writing or freeing it again would be an error. Setting it to NULL makes that clear.` : 'No memory changed.',
      }
    }
    if (f.returned?.fn === name) {
      const addrArgs = args.filter((a) => a.k === 'un' && a.op === '&').map((a) => this.code((a as Expr & { k: 'un' }).e))
      const changed = f.visible.filter((n) => { const b = f.before(n), a = f.after(n); return b !== undefined && a && !a.isArr && !a.isStruct && b !== a.value })
      return {
        what: `This line calls ${name}(${argCodes.join(', ')})${addrArgs.length ? `, giving it the address of ${list(addrArgs)}` : ''}.`,
        why: addrArgs.length
          ? `Passing an address instead of a value lets ${name}() change ${list(addrArgs)} directly, through a pointer.`
          : 'Calling a function runs a reusable piece of code; when it finishes, the program continues right after the call.',
        how: `${args.length ? `Each argument was evaluated and copied into ${name}()'s parameters. ${name}()` : `${name}() takes no arguments. It`} then ran its own lines in a new stack frame, and that frame was removed when it returned.${f.returned.value !== undefined ? ` It returned ${words(f.returned.value)}, but this line does not store it, so that value is lost.` : ''}`,
        effect: `Back in ${f.fn}(): ${changed.length ? `${list(changed.map((n) => `${n} is now ${words(f.after(n)!.value)}`))}.` : 'none of its variables changed.'}`,
      }
    }
    return {
      what: `This line calls the C library function ${name}(${argCodes.join(', ')}).`,
      why: 'The standard library provides ready-made, tested functions for common tasks.',
      how: `The arguments are evaluated and passed to ${name}(), which does its work and returns.`,
      effect: this.changes() || 'No variable shown here changed.',
    }
  }

  // ---- conditions: if, loops, switch
  cond(): StepExplanation {
    const f = this.f
    const s = f.stmt!
    if (s.k === 'switch') {
      const code = this.code(s.e)
      return {
        what: `This line picks which case of the switch runs, based on the value of ${q(code)}.`,
        why: 'A switch chooses one of several paths from a single value, which is clearer than a long chain of if and else.',
        how: `${q(code)} is evaluated${this.vals(s.e, true) ? ` (${this.vals(s.e, true)})` : ''} and gives ${f.switchVal}. C compares it with each case label.`,
        effect: f.switchMatch === 'case' ? `So execution jumps to case ${f.switchVal} and runs from there until a break.` : f.switchMatch === 'default' ? 'No case matches, so execution jumps to default.' : 'No case matches and there is no default, so the whole switch is skipped.',
      }
    }
    const c = s.k === 'if' || s.k === 'while' || s.k === 'dowhile' || s.k === 'for' ? s.c : undefined
    const tf = f.cond ? 'true' : 'false'
    const code = c ? this.code(c) : ''
    const vals = this.vals(c, true)
    const rule = s.k === 'if' || (f.pass ?? 1) === 1 ? ' In C, a condition counts as true when its value is not 0.' : ''
    const check = c ? `${vals ? `Right now ${vals}, so ` : ''}${q(code)} is ${tf}.${rule}` : 'This for loop has no condition, so it counts as always true; only break or return can end it.'
    if (s.k === 'if') {
      return {
        what: `This line checks whether ${q(code)} is true, to decide what runs next.`,
        why: `An if statement lets the program react to its data: it runs a block only when the condition holds${s.b ? ', and the else branch otherwise' : ''}.`,
        how: check,
        effect: f.cond ? 'So the block under the if runs next.' : s.b ? 'So the else branch runs next.' : 'So the block is skipped, and the program continues after it.',
      }
    }
    const pass = f.pass ?? 1
    let what = `This line checks the loop condition ${q(code)}.`
    let how = check
    if (s.k === 'for') {
      const init = s.init?.k === 'decl' ? s.init.items.map((i) => `${i.name}${i.init ? ` = ${this.code(i.init)}` : ''}`).join(', ') : s.init?.k === 'expr' ? this.code(s.init.e) : ''
      const step = s.step ? this.code(s.step) : ''
      what = `This line checks the condition of the for loop${code ? `, ${q(code)}` : ''}, to decide whether the body runs again.`
      const before = pass === 1 ? (init ? `The loop starts by running ${q(init)} once. ` : '') : step ? `First the update ${q(step)} ran${this.changes() ? ` (${this.changes().replace(/\.$/, '')})` : ''}. ` : ''
      how = `${before}${check}`
    } else if (s.k === 'dowhile') {
      what = `This line checks the do-while condition ${q(code)}, after the body has already run once.`
    }
    return {
      what,
      why: s.k === 'dowhile'
        ? 'A do-while loop always runs its body at least once, then repeats it while the condition stays true.'
        : 'A loop repeats its body as long as the condition stays true, so the same steps can handle many values without copying code.',
      how,
      effect: f.cond
        ? `So the loop body runs${s.k === 'dowhile' ? ' again' : ` for the ${ordinal(pass)} time`}.`
        : `So the loop stops${s.k === 'dowhile' ? '' : ` after ${plural(pass - 1, 'pass', 'passes')}`}, and the program continues with the line after the loop.`,
    }
  }

  ret(): StepExplanation {
    const f = this.f
    const s = f.stmt as (Stmt & { k: 'ret' }) | undefined
    const v = f.retVal !== undefined ? words(f.retVal) : undefined
    const main = f.fn === 'main'
    const vals = s?.e ? this.vals(s.e) : ''
    return {
      what: main ? `This line ends main and returns ${v ?? 'nothing'} to the operating system.`
        : v !== undefined ? `This line ends ${f.fn}() and sends the value ${v} back to ${f.caller}().`
        : `This line ends ${f.fn}() and goes back to ${f.caller}(). A void function sends no value back.`,
      why: main ? 'By convention, main returns 0 when the program finished successfully.'
        : v !== undefined ? 'return hands the function’s result to its caller, which can store it in a variable or use it in an expression.'
        : 'return ends the function, here or earlier than its last line.',
      how: `${s?.e ? `${q(this.code(s.e))} is evaluated${vals ? ` (${vals})` : ''}, giving ${v}. ` : ''}Then ${f.fn}()'s stack frame, with its parameters and local variables, is removed.${f.caller === f.fn ? ' This returns to an earlier call of the same function.' : ''}`,
      effect: main ? 'The program ends after this.' : `Execution continues in ${f.caller}(), at the line that called ${f.fn}()${v !== undefined ? `, where the call is replaced by ${v}` : ''}.`,
    }
  }

  enter(): StepExplanation {
    const f = this.f
    if (f.fn === 'main' && !f.caller) {
      return {
        what: 'The program starts running in main.',
        why: 'Every C program begins with main: it is where execution starts.',
        how: 'A stack frame for main is created. It will hold main’s local variables as they are declared.',
        effect: 'Next, the first line inside main runs.',
      }
    }
    const ps = f.params ?? []
    const ptrs = ps.filter((p) => p.isPtr && p.pointsTo)
    const recursive = f.caller === f.fn
    return {
      what: `${f.caller}() calls ${f.fn}(), so execution jumps to the start of ${f.fn}().`,
      why: recursive
        ? `${f.fn}() calls itself (recursion). Each call works on a smaller part of the problem and has its own copies of its variables.`
        : `A function packages one task so it can be reused. ${f.caller}() waits at the call until ${f.fn}() returns.`,
      how: `A new stack frame is created for ${f.fn}() on top of ${f.caller}()’s frame.${ps.length ? ` Each parameter receives a copy of its argument: ${list(ps.map((p) => `${p.name} gets ${words(p.value)}`))}.` : ' It has no parameters.'}`,
      effect: ptrs.length
        ? `${list(ptrs.map((p) => `${p.name} holds the address of ${p.pointsTo}`))}, so ${f.fn}() can change ${list(ptrs.map((p) => p.pointsTo!))} through ${list(ptrs.map((p) => `*${p.name}`))}.`
        : ps.length ? `The parameters are copies, so changing them inside ${f.fn}() does not change the caller’s variables (pass by value).` : `${f.fn}() now runs its own lines.`,
    }
  }

  end(): StepExplanation {
    const leaks = this.f.leaks ?? 0
    return {
      what: 'main has finished, so the program ends.',
      why: 'A program ends when main returns.',
      how: 'All stack frames have been removed, so every local variable is gone.',
      effect: leaks ? `${plural(leaks, 'heap block was', 'heap blocks were')} never freed. In a program that keeps running, memory that is never freed keeps piling up (a memory leak).` : 'Every heap block was freed, so no memory leaked.',
    }
  }

  error(): StepExplanation {
    return {
      what: `The program stops on this line because of an error: ${this.f.error ?? 'an invalid operation'}.`,
      why: 'CForge checks every memory access and value. In real C this mistake is undefined behaviour: the program might crash, or keep running with wrong values that are hard to trace.',
      how: 'Look at the memory view: it shows the values and pointers exactly as they were when the error happened.',
      effect: 'Nothing after this line runs.',
    }
  }
}

export const explainStep = (f: StepFacts): StepExplanation => new Explainer(f).explain()

/** The explanation as one text, in the order: what, why, how, effect (for voice-over and the transcript). */
export const explanationText = (x: StepExplanation) => [x.what, x.why, x.how, x.effect].filter(Boolean).join(' ')

/** Sentences of an explanation: split after . ! ? and a space, but never inside “quoted code”. */
export function explanationSentences(text: string): string[] {
  const out: string[] = []
  let depth = 0, start = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '“') depth++
    else if (c === '”') depth = Math.max(0, depth - 1)
    else if (depth === 0 && (c === '.' || c === '!' || c === '?') && /\s/.test(text[i + 1] ?? ' ')) {
      out.push(text.slice(start, i + 1).trim())
      start = i + 1
    }
  }
  if (text.slice(start).trim()) out.push(text.slice(start).trim())
  return out.filter(Boolean)
}

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length
/** Effects that say nothing changed: left out of the short narration. */
const NO_CHANGE = /^(No memory changed|No variable shown here changed|Nothing visible was printed)\.?$/
/** Shortening for the short narration: parenthetical asides and the purpose clause (", to decide …") go. */
const trimAside = (s: string) => s.replace(/\s*\([^()]*\)/g, '').replace(/,\s*to decide [^.]*/g, '').replace(/\s+,/g, ',').replace(/\s{2,}/g, ' ').trim()
/** An effect that reports this run's outcome or a changed value (kept in preference to the action when only one fits). */
const isChange = (s: string) => /^So |now|changed|released|shows/.test(s)

/** Medium narration (D8): one or two sentences, at most 30 words where practical. What the line does (the first sentence
 *  of "what"), then the significant change it made (the first sentence of "effect"); the general "why" and the memory
 *  mechanics ("how") are left to the written explanation, which stays complete on screen. */
export function shortStepSpeech(snaps: { line: number; narration: string[]; explain?: StepExplanation }[], i: number): string {
  const s = snaps[i]
  if (!s) return ''
  const x = s.explain
  if (!x) return explanationSentences(s.narration.join('. '))[0] ?? ''
  let what = explanationSentences(x.what)[0] ?? ''
  let effect = explanationSentences(x.effect)[0] ?? ''
  if (NO_CHANGE.test(effect)) effect = ''
  // a general statement already said in this run (e.g. "the parameters are copies") is not repeated; outcomes and values are
  if (effect && !isChange(effect) && !/\d/.test(effect) && snaps.slice(0, i).some((p) => p.explain && explanationSentences(p.explain.effect)[0] === effect)) effect = ''
  const fits = () => wordCount(what) + wordCount(effect) <= 30
  if (!fits()) { what = trimAside(what); effect = trimAside(effect) }
  // still too long: keep the change it made when there is one, otherwise what the line does
  if (!fits() && effect) return isChange(effect) ? effect : what
  return [what, effect].filter(Boolean).join(' ')
}

/** What the voice-over reads for step i: the explanation in the order what, why, how, effect. The "why" is left out when
 *  the same line already gave the same reason earlier in this run (each pass of a loop), so repeats stay short. */
export function stepSpeech(snaps: { line: number; narration: string[]; explain?: StepExplanation }[], i: number): string {
  const s = snaps[i]
  if (!s) return ''
  const x = s.explain
  if (!x) return s.narration.join('. ')
  const said = snaps.slice(0, i).some((p) => p.line === s.line && p.explain?.why === x.why)
  return [x.what, said ? '' : x.why, x.how, x.effect].filter(Boolean).join(' ')
}
