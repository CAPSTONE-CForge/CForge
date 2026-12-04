// Research data integrity (same rules as the grading service, src/adaptive/serverRules.ts): the server decides the context
// of an attempt and the kind of an item answer from the student's log, and labels who measured each event.
import { describe, expect, it } from 'vitest'
import { item, newStudent } from './helpers'
import { correctItemResponse, correctSubmission } from './support/replay'
import { ACT } from '../src/content/bank'

describe('evidence integrity', () => {
  it('records the server context even when the client claims verification', async () => {
    const st = await newStudent()
    const { event } = await st.s.evaluation.evaluate({ activityId: '1.1-E2', submission: correctSubmission(ACT['1.1-E2']), context: 'verification', remediationId: 'rem-forged' })
    expect(event.type).toBe('attempt')
    if (event.type !== 'attempt') return
    expect(event.payload.context).toBe('practice')
    expect(event.payload.clientContext).toBe('verification')
    expect(event.payload.remediationId).toBeUndefined()
  })

  it('accepts one skill-check answer per item per run', async () => {
    const st = await newStudent()
    const d = item('d1.1a')
    await st.s.evaluation.evaluateItem({ itemId: d.id, response: { kind: 'skip' } })
    await expect(st.s.evaluation.evaluateItem({ itemId: d.id, response: correctItemResponse(d) })).rejects.toMatchObject({ status: 409 })
  })

  it('labels server-recorded and client-reported events with their provenance and versions', async () => {
    const st = await newStudent()
    const { event } = await st.s.evaluation.evaluate({ activityId: '1.1-E2', submission: correctSubmission(ACT['1.1-E2']), context: 'practice', activeMs: 1200 })
    expect(event.payload.provenance).toMatchObject({ reportedBy: 'server', clientFields: ['responseMs'] })
    const [opened] = await st.s.progress.append([{ type: 'activity_opened', payload: { activityId: '1.1-E2' } }])
    expect(opened.payload.provenance?.reportedBy).toBe('client')
    expect(opened.payload.provenance?.versions?.thresholds).toMatch(/^thresholds-/)
  })
})
