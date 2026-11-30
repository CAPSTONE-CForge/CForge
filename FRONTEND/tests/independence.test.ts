// "Independent" as the proposal defines it (Evaluation B): no hints, AI explanations, narration or concept references.
// The visualizer makes a try guided only on predict activities (trace, memory), where it shows the answer (Table 15).
import { describe, expect, it } from 'vitest'
import { primaryIndicators } from '../src/adaptive'
import { computeAssistance } from '../src/services/assistance'
import { newStudent, submit } from './helpers'

const last = async (st: Awaited<ReturnType<typeof newStudent>>) => (await st.model()).attempts.at(-1)!
const note = (st: Awaited<ReturnType<typeof newStudent>>, activityId: string, kind: 'narration' | 'reference' | 'visualizer') =>
  st.s.progress.append([{ type: 'assist', payload: { activityId, kind, source: 'student' } }])

describe('independent means no help of any kind', () => {
  it('a tutor question (T2) is recorded by the server and makes the pass guided', async () => {
    const st = await newStudent()
    const r = await st.s.tutor.ask({ activityId: '1.1-E2', question: 'now' })
    expect(r.event).toMatchObject({ type: 'assist', payload: { activityId: '1.1-E2', kind: 'tutor' } })
    await submit(st, '1.1-E2')
    expect(await last(st)).toMatchObject({ passed: true, independent: false, guided: true, assistance: { help: ['tutor'] } })
  })
  it.each(['narration', 'reference'] as const)('%s makes the pass guided', async (kind) => {
    const st = await newStudent()
    await note(st, '1.1-E2', kind)
    await submit(st, '1.1-E2')
    expect(await last(st)).toMatchObject({ independent: false, guided: true })
    expect((await st.model()).decisions.at(-1)?.reason).toContain(kind === 'narration' ? 'narration' : 'a concept reference')
  })
  it('help counts for the next try only, like hints', async () => {
    const st = await newStudent()
    await note(st, '1.1-M2', 'narration')
    await submit(st, '1.1-M2', { kind: 'code', code: 'int nope;' })
    await submit(st, '1.1-M2')
    expect((await last(st)).independent).toBe(true)
  })
  it('the visualizer is allowed on write and fix activities, but makes a prediction guided', async () => {
    const st = await newStudent()
    await note(st, '1.1-E2', 'visualizer') // code
    await submit(st, '1.1-E2')
    expect((await last(st)).independent).toBe(true)
    await note(st, '1.1-E1', 'visualizer') // trace
    await submit(st, '1.1-E1')
    expect(await last(st)).toMatchObject({ passed: true, independent: false })
  })
  it('computeAssistance (shared with the server) applies the same rules', () => {
    const ev = (kind: string, activityId = 'x') => ({ id: kind, studentId: 's', ts: '2026-11-30T00:00:00Z', schemaVersion: 1, type: 'assist', payload: { activityId, kind, source: 'student' } }) as never
    expect(computeAssistance([ev('visualizer'), ev('narration'), ev('reference')], 'x', 'code')).toEqual({ hintMax: 0, visualizerBeforePass: false, revealed: false, help: ['narration', 'reference'] })
    expect(computeAssistance([ev('visualizer')], 'x', 'trace').visualizerBeforePass).toBe(true)
    expect(computeAssistance([ev('tutor', 'other')], 'x', 'code')).toEqual({ hintMax: 0, visualizerBeforePass: false, revealed: false })
  })
  it('a failed try with help makes the activity guided in SCR', async () => {
    const st = await newStudent()
    await note(st, '1.1-M2', 'reference')
    await submit(st, '1.1-M2', { kind: 'code', code: 'int nope;' })
    await submit(st, '1.1-M2')
    const f = primaryIndicators(await st.model(), st.content).scr.find((r) => r.module === 'functions')!
    expect(f.guided).toEqual({ n: 1, d: 1, pct: 100 })
  })
})
