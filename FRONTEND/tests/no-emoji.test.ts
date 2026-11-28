import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Pictographs, dingbat check/cross marks, refresh and play glyphs that render as emoji. Plain arrows (→ ←) and difficulty dots are fine.
const EMOJI = /[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{21BA}\u{21BB}\u{25B6}\u{25C0}\u{23E9}-\u{23FA}]/u
const ALLOW: string[] = [] // files allowed to contain one (none today)

function walk(dir: string, out: string[] = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(tsx?|css|html)$/.test(n)) out.push(p)
  }
  return out
}

describe('no emoji in the interface', () => {
  it('src/ has no emoji or emoji-style status marks', () => {
    const bad = walk('src').filter((f) => !ALLOW.some((a) => f.endsWith(a))).flatMap((f) => readFileSync(f, 'utf8').split('\n').map((l, i) => (EMOJI.test(l) ? `${f}:${i + 1}: ${l.trim().slice(0, 80)}` : '')).filter(Boolean))
    expect(bad).toEqual([])
  })
})
