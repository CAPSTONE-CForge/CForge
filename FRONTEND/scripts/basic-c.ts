// Content may use only basic C. Exceptions are the constructs an objective itself teaches.
import { lex, type Tok } from '../src/engine/c/parser'

export type Finding = { construct: string; line: number }

const TYPES = new Set(['int', 'char', 'float', 'double', 'void', 'long', 'short', 'unsigned', 'signed'])
const BITWISE = new Set(['|', '^', '~', '<<', '>>', '|=', '&=', '^=', '<<=', '>>='])
const KEYWORDS = new Set(['switch', 'goto', 'sizeof', 'struct', 'union', 'typedef', 'enum'])
const HEAP = new Set(['malloc', 'calloc', 'realloc', 'free'])

/** Objectives allowed to use each construct; 'IC' is the integrated challenges. */
const ALLOWED: Record<string, string[]> = {
  'malloc/free': ['3.3', '3.4', '3.5', '3.6', '3.7', '2.7', '2.8', 'IC'],
  sizeof: ['3.3', '3.4', '3.5', '3.6', '3.7', '2.4', '2.7', '2.8', 'IC'],
  struct: ['2.5', '2.7', '2.8', 'IC'],
  typedef: ['2.5', '2.7', '2.8', 'IC'],
  'function pointer': ['2.6', '2.8'],
  'pointer-to-pointer (**)': ['3.4', '2.8'],
}

// shortcut: token patterns, not a full parse; a comma operator inside plain parentheses is not seen
function scan(t: Tok[]): Finding[] {
  const out: Finding[] = []
  const v = (i: number) => (t[i] && t[i].t !== 'str' && t[i].t !== 'chr' ? String(t[i].v) : '')
  const value = (i: number) => t[i]?.t === 'num' || v(i) === ']' || (t[i]?.t === 'id' && v(i) !== 'return' && !TYPES.has(v(i)))
  let depth = 0
  let start = 0
  let forDepth = 0
  const braces: boolean[] = [] // true inside an initializer list
  for (let i = 0; i < t.length; i++) {
    const x = v(i)
    const add = (construct: string) => out.push({ construct, line: t[i].line })
    // "f(?, ?)" is a blank for the student to fill, not a ternary
    if (x === '?' && ![',', ')'].includes(v(i + 1))) add('ternary ? :')
    if (BITWISE.has(x)) add('bitwise operator')
    if (x === '&' && (value(i - 1) || (v(i - 1) === ')' && !TYPES.has(v(i - 2))))) add('bitwise operator')
    if (KEYWORDS.has(x)) add(x)
    if (x === 'do') add('do-while')
    if (HEAP.has(x) && v(i + 1) === '(') add('malloc/free')
    const stars = x === '**' || (x === '*' && v(i + 1) === '*')
    // "a * *p" multiplies; a capitalised name before the stars is a type
    if (stars && v(i - 1) !== '*' && v(i - 1) !== ')' && (!value(i - 1) || /^[A-Z]/.test(v(i - 1)))) add('pointer-to-pointer (**)')
    if (x === '(' && v(i + 1) === '*' && t[i + 2]?.t === 'id' && v(i + 3) === ')' && v(i + 4) === '(') add('function pointer')
    if (x === '(' && TYPES.has(v(i + 1)) && v(i - 1) !== 'sizeof') {
      let j = i + 1
      while (TYPES.has(v(j)) || v(j) === '*') j++
      if (v(j) === ')' && (t[j + 1]?.t === 'id' || t[j + 1]?.t === 'num' || ['(', '&', '*', '-'].includes(v(j + 1)))) add('cast')
    }
    if (x === 'for' && v(i + 1) === '(') forDepth = depth + 1
    if (x === '(' || x === '[') depth++
    if (x === ')' || x === ']') depth--
    if (forDepth && depth < forDepth && x === ')') forDepth = 0
    if (x === '{') braces.push(v(i - 1) === '=' || braces.at(-1) === true)
    if (x === '}') braces.pop()
    if (x === '{' || x === '}' || (x === ';' && depth === 0)) start = i + 1
    if (x === ',' && braces.length && !braces.at(-1)) {
      // a comma at statement level (or in a for header) that is not separating declarators
      const from = forDepth && depth === forDepth ? t.findLastIndex((_, k) => k < i && v(k) === 'for') + 2 : depth === 0 ? start : -1
      let s = from
      while (['static', 'const'].includes(v(s))) s++
      if (from >= 0 && !TYPES.has(v(s)) && t[s]?.t === 'id' && ['=', '++', '--', '(', '+=', '-=', '['].includes(v(s + 1))) add('comma operator')
    }
  }
  return out
}

/** Every disallowed construct in a piece of code, minus what the objective may use. Code that does not lex gives none. */
export function findNonBasic(code: string, objective?: string): Finding[] {
  let tokens: Tok[]
  try {
    tokens = lex(code)
  } catch {
    return []
  }
  return scan(tokens).filter((f) => !ALLOWED[f.construct]?.includes(objective ?? ''))
}

// prose (titles, tasks, hints) is checked only when it holds code
const CODE = /;\s*$|;\s*\n|\{[\s\S]*\}|#include/m

/** Walk an activity, item or lab and return one message per finding. */
export function checkBasicC(id: string, content: unknown, objective?: string, path = ''): string[] {
  if (typeof content === 'string') {
    if (!CODE.test(content)) return []
    return findNonBasic(content, objective).map((f) => `${id} ${path} line ${f.line}: ${f.construct} is not basic C`)
  }
  if (!content || typeof content !== 'object') return []
  return Object.entries(content).flatMap(([k, v]) => checkBasicC(id, v, objective, path ? `${path}.${k}` : k))
}
