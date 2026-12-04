// Phase 4 (assistance records and narration): per-visit visualizer and playback counts (FR-VIS-08, FR-VO-08, D29), their
// protection against loss and duplicates, laboratory engagement records, the memory server's checks (mirroring the
// backend), and the short Medium narration (FR-VO-07, D8).
import { beforeEach, describe, expect, it } from 'vitest'
import { beginVisit, endVisit, flushSavedVisits, notePlayback, noteRun, noteStep, saveOpenVisits, takeVisitStats, type VisitEvent } from '../src/state/visitStats'
import { ServiceError } from '../src/services/errors'
import { ACT } from '../src/content/bank/index'
import { isReleased } from '../src/content/release'
import { runC } from '../src/engine/c/interpreter'
import { assembleProgram } from '../src/engine/grading/harness'
import { explanationSentences, shortStepSpeech, stepSpeech } from '../src/engine/c/explain'
import { newStudent } from './helpers'

// the browser's storage, for the node test environment
const mem = new Map<string, string>()
;(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(), key: () => null, get length() { return mem.size },
} as Storage
const saved = () => JSON.parse(mem.get('cforge.visits.pending') ?? '{}') as Record<string, VisitEvent & { studentId: string; savedAt: number }>
beforeEach(() => mem.clear())

describe('visit counts', () => {
  it('nothing is reported for a visit without the visualizer', () => {
    expect(takeVisitStats('1.1-E1')).toEqual({})
  })

  it('counts distinct steps of the latest run, runs and playback presses, then starts over', () => {
    const first = Array(6).fill(0), second = Array(5).fill(0)
    noteRun('1.1-E1', first)
    noteRun('1.1-E1', first) // the same run noted twice counts once
    noteStep('1.1-E1', 0)
    noteStep('1.1-E1', 3)
    noteRun('1.1-E1', second) // a new run: its steps are counted again
    for (const s of [0, 1, 1, 2]) noteStep('1.1-E1', s)
    for (const k of ['play', 'pause', 'play', 'narratedStep', 'narratedStep', 'speechError', 'replay'] as const) notePlayback('1.1-E1', k)
    noteStep('2.1-E1', 0) // another activity is kept apart
    expect(takeVisitStats('1.1-E1')).toEqual({
      viewer: { runs: 2, stepsViewed: 3, stepsTotal: 5, maxStep: 3 },
      playback: { play: 2, pause: 1, replay: 1, narratedSteps: 2, speechErrors: 1 },
    })
    expect(takeVisitStats('1.1-E1')).toEqual({})
  })

  it('steps viewed without playback report no playback', () => {
    noteRun('1.2-E1', Array(4).fill(0))
    noteStep('1.2-E1', 0)
    expect(takeVisitStats('1.2-E1')).toEqual({ viewer: { runs: 1, stepsViewed: 1, stepsTotal: 4, maxStep: 1 } })
  })
})

describe('visit records survive closing and are sent once (D29)', () => {
  const start = (studentId = 'student-a', key = '1.1-E1') => beginVisit({ studentId, type: 'activity_left', key, base: { activityId: key }, activeMs: () => 1234 })

  it('an open visit is saved in the browser with its id, counts and visible time', () => {
    const id = start()
    noteRun('1.1-E1', Array(3).fill(0))
    noteStep('1.1-E1', 1)
    saveOpenVisits()
    expect(saved()[id]).toMatchObject({ type: 'activity_left', studentId: 'student-a', payload: { activityId: '1.1-E1', visitId: id, activeMs: 1234, viewer: { runs: 1, stepsViewed: 1 } } })
    return endVisit(id, async () => undefined)
  })

  it('a delivered record is removed; ending twice sends once', async () => {
    const id = start()
    const sent: VisitEvent[] = []
    await endVisit(id, async (e) => { sent.push(...e) })
    await endVisit(id, async (e) => { sent.push(...e) })
    expect(sent).toHaveLength(1)
    expect(sent[0].payload.visitId).toBe(id)
    expect(saved()).toEqual({})
  })

  it('a record that could not be sent is sent on the next load, marked recovered', async () => {
    const id = start()
    await endVisit(id, async () => { throw new TypeError('Failed to fetch') }) // offline or page closed
    expect(saved()[id]).toBeDefined()
    const sent: VisitEvent[] = []
    await flushSavedVisits('student-a', async (e) => { sent.push(...e) })
    expect(sent).toEqual([expect.objectContaining({ type: 'activity_left', payload: expect.objectContaining({ visitId: id, recovered: true }) })])
    expect(saved()).toEqual({})
  })

  it('a record the server refuses is dropped; another account keeps its own; old records are dropped', async () => {
    const refused = start()
    await endVisit(refused, async () => { throw new ServiceError('VALIDATION', 'Laboratory engagement records are not available yet.', 422) })
    expect(saved()[refused]).toBeUndefined()
    const other = start('student-b')
    await endVisit(other, async () => { throw new TypeError('offline') })
    const sent: VisitEvent[] = []
    await flushSavedVisits('student-a', async (e) => { sent.push(...e) })
    expect(sent).toHaveLength(0)
    expect(saved()[other]).toBeDefined()
    const m = saved()
    m[other].savedAt = Date.now() - 8 * 24 * 3600_000
    mem.set('cforge.visits.pending', JSON.stringify(m))
    await flushSavedVisits('student-b', async (e) => { sent.push(...e) })
    expect(sent).toHaveLength(0)
    expect(saved()).toEqual({})
  })

  it('a visit still open is not sent by a flush (only when it ends)', async () => {
    const id = start()
    const sent: VisitEvent[] = []
    await flushSavedVisits('student-a', async (e) => { sent.push(...e) })
    expect(sent).toHaveLength(0)
    await endVisit(id, async (e) => { sent.push(...e) })
    expect(sent).toHaveLength(1)
  })
})

describe('the server checks visit records', () => {
  const viewer = { runs: 1, stepsViewed: 2, stepsTotal: 4, maxStep: 2 }
  const playback = { play: 1, pause: 0, replay: 0, narratedSteps: 1, speechErrors: 0 }
  const VISIT = '6f1c3b0e-2a4d-4c55-9a7e-3d2f1b0c9e88'
  const left = (payload: Record<string, unknown>) => [{ type: 'activity_left' as const, payload: { activityId: '1.1-E1', activeMs: 1000, ...payload } as never }]

  it('accepts the counts and keeps them in the log', async () => {
    const st = await newStudent()
    const [stored] = await st.s.progress.append(left({ viewer, playback }))
    expect(stored.payload).toMatchObject({ viewer, playback })
    await expect(st.s.progress.append(left({}))).resolves.toHaveLength(1)
  })

  it('stores one record per visit id, also when a recovered copy arrives later', async () => {
    const st = await newStudent()
    expect(await st.s.progress.append(left({ visitId: VISIT, viewer }))).toHaveLength(1)
    expect(await st.s.progress.append(left({ visitId: VISIT, viewer, recovered: true }))).toHaveLength(0)
    expect((await st.s.progress.events()).filter((e) => e.type === 'activity_left')).toHaveLength(1)
  })

  it('accepts a laboratory engagement record and refuses a malformed one', async () => {
    const st = await newStudent()
    const lab = { type: 'lab_left' as const, payload: { module: 'functions', experimentId: 'body', visitId: VISIT, activeMs: 900, playback } as never }
    expect(await st.s.progress.append([lab])).toHaveLength(1)
    expect(await st.s.progress.append([lab])).toHaveLength(0)
    await expect(st.s.progress.append([{ type: 'lab_left', payload: { module: 'files', experimentId: 'x' } as never }])).rejects.toThrow('Invalid activity record.')
  })

  it('refuses anything else', async () => {
    const st = await newStudent()
    for (const bad of [
      { code: 'int main(void){}' },
      { viewer: { ...viewer, extra: 1 } },
      { viewer: { runs: 1, stepsViewed: 2, stepsTotal: 4 } },
      { playback: { ...playback, play: -1 } },
      { playback: { ...playback, pause: 1.5 } },
      { playback: { ...playback, replay: '1' } },
      { viewer: { ...viewer, stepsTotal: 100001 } },
      { visitId: 'not-a-uuid' },
      { recovered: 'yes' },
    ]) await expect(st.s.progress.append(left(bad)), JSON.stringify(bad)).rejects.toThrow('Invalid activity record.')
  })
})

describe('short narration for Medium activities (D8)', () => {
  const words = (s: string) => s.split(/\s+/).filter(Boolean).length
  const runs = Object.values(ACT).filter((a) => isReleased(a) && a.diff === 'medium').map((a) => {
    const t = a.tests[0]
    return { id: a.id, snaps: runC(assembleProgram(a.mode, a.ref, t?.main), { stdin: t?.stdin }).snapshots }
  })

  it('covers every released Medium activity: one or two sentences, at most 30 words, never empty', () => {
    expect(runs).toHaveLength(69)
    let steps = 0
    for (const r of runs) {
      expect(r.snaps.length, r.id).toBeGreaterThan(0)
      r.snaps.forEach((_, i) => {
        const t = shortStepSpeech(r.snaps, i)
        steps++
        expect(t.length, `${r.id}#${i}`).toBeGreaterThan(0)
        expect(words(t), `${r.id}#${i}: ${t}`).toBeLessThanOrEqual(30)
        expect(explanationSentences(t).length, `${r.id}#${i}: ${t}`).toBeLessThanOrEqual(2)
      })
    }
    expect(steps).toBeGreaterThan(1000)
  })

  it('says what the line does and the change it made, shorter than the detailed narration', () => {
    const snaps = runC('#include <stdio.h>\nvoid bump(int *p) {\n    *p = *p + 1;\n}\nint main(void) {\n    int x = 4;\n    int *q = &x;\n    bump(q);\n    printf("%d\\n", x);\n    return 0;\n}\n').snapshots
    const all = snaps.map((_, i) => shortStepSpeech(snaps, i))
    expect(all.some((t) => /q now points to x/.test(t))).toBe(true) // pointer change
    expect(all.some((t) => /x .*changed from 4 to 5|x is now 5/.test(t))).toBe(true) // the write through the pointer
    for (let i = 0; i < snaps.length; i++) expect(words(all[i])).toBeLessThan(words(stepSpeech(snaps, i)) + 1)
  })

  it('does not repeat a general statement on every call', () => {
    const snaps = runC('#include <stdio.h>\nint twice(int n) {\n    return n * 2;\n}\nint main(void) {\n    int a = twice(1);\n    int b = twice(2);\n    printf("%d %d\\n", a, b);\n    return 0;\n}\n').snapshots
    const said = snaps.map((_, i) => shortStepSpeech(snaps, i)).filter((t) => /parameters are copies/.test(t))
    expect(said).toHaveLength(1)
  })
})
