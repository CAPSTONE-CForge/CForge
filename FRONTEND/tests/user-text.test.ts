import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// CForge is the real system: no user-facing text says demo, mock, fake or simulated. Code names stay (services/mock,
// the sub-skill `demo` field, the `interactive_demo` decision): they are identifiers, paths or keys, i.e. string literals
// with no spaces, or not strings at all. Allowed: the SO 2.2 title "Simulated Pass-by-Reference" (the C term, from the
// proposal) and stories in activities ("a growth simulation").
const BANNED = /mock|fake|demos?|simulated|simulator/i
const ALLOWED = /Simulated Pass-by-Reference/g
function walk(dir: string, out: string[] = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(tsx?|html)$/.test(n) && !/\.test\.ts$/.test(n)) out.push(p)
  }
  return out
}
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')

describe('user-facing text', () => {
  it('string literals with spaces and JSX text in src/ never say demo, mock, fake or simulated', () => {
    const bad: string[] = []
    for (const f of [...walk('src'), 'index.html']) {
      const src = stripComments(readFileSync(f, 'utf8'))
      const literals = [...src.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3].replace(/\$\{[^}]*\}/g, ''))
      const jsxText = [...src.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)].map((m) => m[1])
      for (const t of [...literals.filter((l) => /\s/.test(l)), ...jsxText]) if (BANNED.test(t.replace(ALLOWED, ''))) bad.push(`${f}: ${t.trim().slice(0, 80)}`)
    }
    expect(bad).toEqual([])
  })
})
