import { describe, expect, it } from 'vitest'
import { OVERVIEWS } from '../src/overviews/topics'
import { runC } from '../src/engine/c/interpreter'
import { findNonBasic } from '../scripts/basic-c'
import { ACTIVITIES } from '../src/content/bank/index'
import { CHALLENGES } from '../src/content/challenges'
import { allForms } from '../src/content/formal/forms'

const ALL = [...ACTIVITIES, ...CHALLENGES, ...allForms().flatMap((f) => f.tasks.map((t) => t.activity))]
const strip = (l: string) => l.replace(/\/\*.*?\*\/|\/\/.*$/g, '').replace(/\s+/g, '')
const TRIVIAL = new Set(['', '{', '}', 'return0;', 'intmain(void){', '#include<stdio.h>'])
const lines = (code: string) => code.split('\n').map(strip).filter((l) => !TRIVIAL.has(l))
/** Everything an activity keeps from students: its reference solution and its tests' driver code (hidden or not). */
const secretOf = (a: (typeof ALL)[number]) => [a.ref, ...a.tests.map((t) => t.main ?? '')].join('\n')
const texts = (o: (typeof OVERVIEWS)[keyof typeof OVERVIEWS]) => [o.what, o.why, o.watch, ...o.keyIdeas, ...o.mistakes.flatMap((m) => [m.mistake, m.instead]), ...o.terms.flatMap((t) => [t.term, t.meaning])]
/** The inline code in the prose, e.g. `*p = 9`. */
const snippets = (o: (typeof OVERVIEWS)[keyof typeof OVERVIEWS]) => texts(o).flatMap((t) => [...t.matchAll(/`([^`]+)`/g)].map((m) => m[1]))

describe('topic overviews', () => {
  it('every module has an overview with all its parts', () => {
    expect(Object.keys(OVERVIEWS).sort()).toEqual(['functions', 'params', 'pointers'])
    for (const [id, o] of Object.entries(OVERVIEWS)) {
      const sentences = o.what.split(/(?<=\.)\s+(?=[A-Z`])/).length
      expect(sentences, `${id}: What it is`).toBeGreaterThanOrEqual(2)
      expect(sentences, `${id}: What it is`).toBeLessThanOrEqual(3)
      expect(o.why.length, id).toBeGreaterThan(0)
      expect(o.keyIdeas, id).toHaveLength(3)
      expect(o.mistakes, id).toHaveLength(3)
      for (const m of o.mistakes) expect(m.instead.length, `${id}: ${m.mistake}`).toBeGreaterThan(0)
      expect(o.terms.length, id).toBeGreaterThanOrEqual(4)
    }
  })

  it('each sample runs in the built-in interpreter and prints what the overview says', () => {
    for (const [id, o] of Object.entries(OVERVIEWS)) {
      const r = runC(o.sample)
      expect(r.compileErrors, id).toEqual([])
      expect(r.runtimeError, id).toBeUndefined()
      expect(r.output, id).toBe(o.prints)
      expect(r.snapshots.length, id).toBeGreaterThan(3)
    }
  })

  it('the samples and the inline code use only basic C', () => {
    for (const [id, o] of Object.entries(OVERVIEWS)) {
      expect(findNonBasic(o.sample), id).toEqual([])
      for (const s of snippets(o)) expect(findNonBasic(`${s}\n`), `${id}: ${s}`).toEqual([])
    }
  })

  it('no sample gives away an activity: at most 2 shared lines with any solution, never a whole solution', () => {
    for (const [id, o] of Object.entries(OVERVIEWS)) {
      const mine = lines(o.sample)
      for (const a of ALL) {
        const theirs = lines(secretOf(a))
        const shared = mine.filter((l) => theirs.includes(l))
        expect(shared.length, `${id} vs ${a.id}: ${shared.join(' | ')}`).toBeLessThanOrEqual(2)
        if (theirs.length) expect(theirs.every((l) => mine.includes(l)), `${id} contains the whole of ${a.id}`).toBe(false)
      }
    }
  })

  it('no inline example is the fix of a fix activity or a whole solution', () => {
    for (const [id, o] of Object.entries(OVERVIEWS)) {
      const mine = new Set([...lines(o.sample), ...snippets(o).map(strip), ...snippets(o).map((s) => strip(s) + ';')])
      for (const a of ALL) {
        const theirs = lines(secretOf(a))
        if (theirs.length) expect(theirs.every((l) => mine.has(l)), `${id} holds all of ${a.id}`).toBe(false)
        if (a.kind !== 'fix') continue
        const before = new Set(lines(a.starter))
        const fixed = lines(a.ref).filter((l) => !before.has(l))
        if (fixed.length) expect(fixed.every((l) => mine.has(l)), `${id} shows the fix of ${a.id}: ${fixed.join(' | ')}`).toBe(false)
      }
    }
  })

  it('the text has no emoji and never says demo, mock, fake or simulated', () => {
    const all = Object.values(OVERVIEWS).flatMap((o) => [...texts(o), o.sample])
    expect(all.filter((t) => /\b(demo|mock|fake|simulat\w*)\b/i.test(t))).toEqual([])
    expect(all.filter((t) => /[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]/u.test(t))).toEqual([])
  })
})
