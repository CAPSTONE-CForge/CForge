import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Students never see the word "mock". Code names stay (services/mock, mode === 'mock', createMockServices, mockInbox):
// they are identifiers, paths or keys, i.e. string literals with no spaces, or not strings at all.
function walk(dir: string, out: string[] = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(tsx?|html)$/.test(n) && !/\.test\.ts$/.test(n)) out.push(p)
  }
  return out
}
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')

describe('no "mock" in user-facing text', () => {
  it('string literals with spaces and JSX text in src/ never say mock', () => {
    const bad: string[] = []
    for (const f of [...walk('src'), 'index.html']) {
      const src = stripComments(readFileSync(f, 'utf8'))
      const literals = [...src.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3].replace(/\$\{[^}]*\}/g, ''))
      const jsxText = [...src.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)].map((m) => m[1])
      for (const t of [...literals.filter((l) => /\s/.test(l)), ...jsxText]) if (/mock/i.test(t)) bad.push(`${f}: ${t.trim().slice(0, 80)}`)
    }
    expect(bad).toEqual([])
  })
})
