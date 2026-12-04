// Phase 3 (content and tools): the 207-activity initial release, the reserved pair inside it, and the laboratory and
// interpreter corrections, exercised through the real services, grader and engine.
import { describe, expect, it } from 'vitest'
import { ACT, ACTIVITIES as BANK } from '../src/content/bank'
import { OUTPUT_LIMIT, runC } from '../src/engine/c/interpreter'
import { SEQUENCE } from '../src/content/objectives'
import { HARD_SELECTION, RELEASE } from '../src/content/release'
import { RESERVED_VERIFICATION } from '../src/content/verificationPool'
import { RELEASE_ID, activityAccess, hintCap, overall, recommend, verificationActivity, type EngineContent, type LearnerModel } from '../src/adaptive'
import { applyObjective, newStudent, submit } from './helpers'

describe('initial release (proposal 7.2.4: 207 activities, 3 per difficulty per objective)', () => {
  it('publishes 207 of the 345 authored activities, three Easy, three Medium and three Hard per objective', async () => {
    const st = await newStudent()
    expect(BANK).toHaveLength(345) // the authored bank is kept, not deleted
    expect(st.catalog.activities).toHaveLength(207)
    for (const o of SEQUENCE) {
      const list = st.catalog.activities.filter((a) => a.objective === o)
      for (const d of ['easy', 'medium', 'hard'] as const) expect(list.filter((a) => a.difficulty === d)).toHaveLength(RELEASE.perLevel)
    }
    expect(overall(await st.model(), st.content).total).toBe(207)
    expect(RELEASE_ID).toMatch(/^initial-207-/)
  })
  it('reserves two of the three released Hard activities per objective; the third is Hard practice', async () => {
    const st = await newStudent()
    for (const o of SEQUENCE) {
      const hard = st.catalog.activities.filter((a) => a.objective === o && a.difficulty === 'hard')
      expect(hard.filter((a) => a.reserved).map((a) => a.id).sort()).toEqual([...RESERVED_VERIFICATION[o]].sort())
      expect(hard.filter((a) => !a.reserved)).toHaveLength(1)
    }
  })
  it('arranges every objective as Hard Task 1 (practice), Hard Task 2 and Hard Task 3 (verification)', async () => {
    const st = await newStudent()
    for (const o of SEQUENCE) {
      const sel = HARD_SELECTION[o]
      const hard = st.catalog.activities.filter((a) => a.objective === o && a.difficulty === 'hard')
      expect(hard.map((a) => a.id), o).toEqual([sel.practice, ...sel.verification])
      expect(hard.map((a) => !!a.reserved), o).toEqual([false, true, true])
      expect(new Set([sel.practice, ...sel.verification]).size, o).toBe(3)
      for (const id of sel.verification) {
        const a = ACT[id]
        expect(['code', 'fix'], id).toContain(a.kind)
        expect(a.tests.length, id).toBeGreaterThanOrEqual(3)
        expect(a.tests.filter((t) => t.hidden).length, id).toBeGreaterThanOrEqual(2)
      }
    }
  })
  it('Hard Task 1 is ordinary practice; once verification is offered, Hard Task 2 comes first, then Hard Task 3', async () => {
    const st = await newStudent()
    const [practice, v1, v2] = [HARD_SELECTION['1.1'].practice, ...HARD_SELECTION['1.1'].verification]
    expect(activityAccess(await st.model(), st.content, practice)).toMatchObject({ allowed: true, context: 'practice' })
    expect(hintCap(await st.model(), st.content, practice)).toBe(1) // Hard practice: Level 1 hint only (Table 15)
    expect(activityAccess(await st.model(), st.content, v1).allowed).toBe(false)
    // the activity the engine offers next for the objective's verification (the first open one in release order)
    const offered = (m: LearnerModel, c: EngineContent) => c.byObjective['1.1'].filter((a) => verificationActivity(m, c, a.id)).map((a) => a.id)
    await applyObjective(st, '1.1')
    expect(offered(await st.model(), st.content)).toEqual([v1, v2])
    expect(hintCap(await st.model(), st.content, v1)).toBe(0) // no help during verification
    await submit(st, v1)
    expect(offered(await st.model(), st.content)).toEqual([v2])
    await submit(st, v2)
    expect((await st.model()).objectives['1.1'].status).toBe('demonstrated')
  })
  it('refuses an unreleased bank activity as unknown (404), for reading and for submitting', async () => {
    const st = await newStudent()
    await expect(st.s.content.activity('1.1-E4')).rejects.toMatchObject({ status: 404 })
    await expect(st.s.content.activity('1.1-H5')).rejects.toMatchObject({ status: 404 })
    // the client refuses it (it is not in the engine content) and so does the server
    await expect(submit(st, '1.1-E4')).rejects.toThrow(/Unknown activity/)
    await expect(st.s.evaluation.evaluate({ activityId: '1.1-E4', submission: { kind: 'code', code: '' }, context: 'practice' })).rejects.toMatchObject({ status: 404 })
    expect((await st.s.content.activity('1.1-E3')).id).toBe('1.1-E3')
  })
  it('never recommends or offers for practice an activity outside the release', async () => {
    const st = await newStudent()
    const released = new Set(st.catalog.activities.map((a) => a.id))
    for (const o of ['1.1', '1.2']) await applyObjective(st, o)
    const m = await st.model()
    const id = recommend(m, st.content).activityId
    expect(id && released.has(id)).toBe(true)
    for (const id of Object.keys(st.content.activities)) expect(released.has(id) || id.startsWith('IC-')).toBe(true)
  })
})

describe('laboratories (FR-PG-02, FR-PG-04, FR-PG-10)', () => {
  it('records a prediction with the lab run and never changes a status from it', async () => {
    const st = await newStudent()
    const before = (await st.model()).objectives['1.2']
    await st.s.progress.append([{ type: 'lab_run', payload: { module: 'functions', experimentId: 'body', prediction: 'it prints 8' } }])
    const evs = await st.s.progress.events()
    expect(evs.at(-1)).toMatchObject({ type: 'lab_run', payload: { experimentId: 'body', prediction: 'it prints 8' } })
    const after = (await st.model()).objectives['1.2']
    expect(after.status).toBe(before.status)
    expect(after.recommendedDifficulty).toBe(before.recommendedDifficulty)
  })
  it('refuses an over-long prediction and any field other than module, experimentId and prediction', async () => {
    const st = await newStudent()
    await expect(st.s.progress.append([{ type: 'lab_run', payload: { module: 'functions', experimentId: 'body', prediction: 'x'.repeat(301) } }])).rejects.toMatchObject({ status: 422 })
    await expect(st.s.progress.append([{ type: 'lab_run', payload: { module: 'functions', experimentId: 'body', code: 'int main(void){}' } as never }])).rejects.toMatchObject({ status: 422 })
  })
})

describe('interpreter limits and unsupported constructs (FR-EXE-03, FR-EXE-04, FR-EXE-09, D9)', () => {
  const unsupported: Record<string, [string, RegExp]> = {
    'bit-fields': ['struct F { int a : 3; };\nint main(void) { return 0; }', /Bit-fields/],
    'variadic user functions': ['int sum(int n, ...) { return n; }\nint main(void) { return sum(1, 2); }', /Variadic functions/],
    'stdarg.h': ['#include <stdarg.h>\nint main(void) { return 0; }', /Variadic functions/],
    'threads (header)': ['#include <pthread.h>\nint main(void) { return 0; }', /Threads/],
    'threads (library names)': ['int main(void) { pthread_t t; return 0; }', /Threads \('pthread_t'\)/],
    'inline assembly': ['int main(void) { __asm__("nop"); return 0; }', /Inline assembly/],
    'file input/output': ['#include <stdio.h>\nint main(void) { FILE *f = fopen("x.txt", "r"); return 0; }', /File input\/output/],
    'multiple source files': ['#include "other.c"\nint main(void) { return 0; }', /Multiple source files/],
    'enum': ['enum C { R, G };\nint main(void) { return 0; }', /'enum'/],
    'union': ['union U { int a; };\nint main(void) { return 0; }', /'union'/],
    'goto': ['int main(void) { goto end; end: return 0; }', /goto/],
    'function-like macros': ['#define SQ(x) ((x) * (x))\nint main(void) { return 0; }', /Function-like macros/],
    'variable-length arrays': ['int main(void) { int n = 3; int a[n]; return 0; }', /variable-length arrays/],
  }
  for (const [name, [src, msg]] of Object.entries(unsupported)) {
    it(`rejects ${name} with one message that names it`, () => {
      const r = runC(src)
      expect(r.ok).toBe(false)
      expect(r.compileErrors).toHaveLength(1)
      expect(r.compileErrors[0].msg).toMatch(msg)
    })
  }
  it('a user function that happens to share a file I/O name is still allowed when the program declares it', () => {
    expect(runC('#include <stdio.h>\nint getc(int x) { return x + 1; }\nint main(void) { printf("%d", getc(1)); return 0; }').output).toBe('2')
  })
  it('stops at 10,000 characters of output with an explicit error', () => {
    const r = runC('#include <stdio.h>\nint main(void) { for (int i = 0; i < 2000; i++) printf("abcdefghij"); return 0; }', { record: false })
    expect(r.output).toHaveLength(OUTPUT_LIMIT)
    expect(OUTPUT_LIMIT).toBe(10_000)
    expect(r.runtimeError).toMatchObject({ code: 'E_OUTPUT_LIMIT', msg: expect.stringMatching(/output limit reached/) })
  })
  it('flags a step-limit stop as timed out (200,000 steps, probable infinite loop)', () => {
    const r = runC('int main(void) { while (1) { } return 0; }', { record: false })
    expect(r).toMatchObject({ ok: false, timedOut: true, runtimeError: { code: 'E_STEP_LIMIT', msg: expect.stringMatching(/infinite loop/) } })
    expect(runC('int main(void) { return 0; }').timedOut).toBeUndefined()
  })
  it('returns NULL past the 256 KiB simulated heap', () => {
    const r = runC('#include <stdio.h>\n#include <stdlib.h>\nint main(void) { char *a = malloc(200000); char *b = malloc(100000); printf("%d %d", a != NULL, b == NULL); free(a); return 0; }', { record: false })
    expect(r.output).toBe('1 1')
  })
  it('records at most 1,200 snapshots and says the rest were not recorded', () => {
    const r = runC('int main(void) { int s = 0; for (int i = 0; i < 2000; i++) s += i; return 0; }')
    expect(r.snapshots).toHaveLength(1200)
    expect(r.truncated).toBe(true)
  })
  it('a graded submission that loops forever is unsuccessful and carries the timeout flag into the attempt record', async () => {
    const st = await newStudent()
    const id = '1.1-E2'
    const code = ACT[id].ref.replace('int main(void) {', 'int main(void) {\n    while (1) { }')
    const { evaluation, event } = await st.s.evaluation.evaluate({ activityId: id, submission: { kind: 'code', code }, context: 'practice' })
    expect(evaluation).toMatchObject({ passed: false, timedOut: true })
    expect(event.payload).toMatchObject({ passed: false, timedOut: true })
  })
})
