import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LABS } from '../src/content/labs'

// Students never see the word "mock". Code names may use it:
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

describe('laboratory wording', () => {
  const banned = /\b(demo|mock|fake|simulat\w*)\b/i
  it('the lab page never says demo, fake or simulated', () => {
    const src = stripComments(readFileSync('src/pages/Labs.tsx', 'utf8'))
    const literals = [...src.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3])
    const jsx = [...src.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)].map((m) => m[1])
    expect([...literals.filter((l) => /\s/.test(l)), ...jsx].filter((t) => banned.test(t))).toEqual([])
  })
  it('nor does any experiment text', () => {
    const texts = Object.values(LABS).flatMap((l) => [l.title, l.intro, ...l.experiments.flatMap((e) => [e.title, e.intro, e.observe, e.predict.q, e.predict.a, ...e.controls.flatMap((c) => [c.label, ...(c.type === 'select' ? c.options.map((o) => o.label) : [])])])])
    expect(texts.filter((t) => banned.test(t))).toEqual([])
  })
})
