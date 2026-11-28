// Escalation rule for prerequisite mistakes, tested on the pure engine with hand-built event logs.
import { describe, expect, it } from 'vitest'
import { buildModel, indexContent } from '../src/adaptive'
import { buildCatalog } from '../src/content/catalog'
import { ACT } from '../src/content/bank'
import { DEFAULT_THRESHOLDS, type AttemptPayload, type DiagnosisDTO, type ProgressEventDTO } from '../src/services/api/types'

const content = indexContent(buildCatalog())
let t = 0
function attempt(activityId: string, passed: boolean, subSkill?: string): ProgressEventDTO {
  const a = ACT[activityId]
  const diagnosis: DiagnosisDTO = passed
    ? { status: 'none', subSkill: null, objective: null, signal: null, reason: '', evidence: {}, candidates: [] }
    : { status: 'identified', subSkill: subSkill!, objective: null, signal: 'compiler', reason: 'test', evidence: {}, candidates: [] }
  const payload: AttemptPayload = {
    evaluationId: `e${t}`, activityId, objective: a.so, difficulty: a.diff, kind: a.kind, context: 'practice', submissionNo: 1, passed, compiled: true,
    testsPassed: 0, testsTotal: 1, checksPassed: 0, checksTotal: 0, passedSkills: [], failedSkills: [], diagnosis, code: 'x', assistance: { hintMax: 0, visualizerBeforePass: false, revealed: false },
  }
  return { id: `ev${t}`, studentId: 's', ts: new Date(Date.UTC(2026, 0, 1, 0, 0, t++)).toISOString(), schemaVersion: 1, type: 'attempt', payload }
}
const model = (events: ProgressEventDTO[]) => buildModel(events, content, DEFAULT_THRESHOLDS)
const applied31 = () => [attempt('3.1-M1', true), attempt('3.1-M2', true)]

describe('prerequisite not yet at Applying Independently', () => {
  it('opens the quick check on the first occurrence', () => {
    const m = model([attempt('2.2-E1', false, '3.1.address-of')])
    expect(m.objectives['3.1'].status).not.toBe('applying')
    expect(m.remediation).toMatchObject({ stage: 'confirm', subSkill: '3.1.address-of' })
  })
})

describe('prerequisite already applied independently', () => {
  it('first occurrence is a same-objective mistake; the same mistake within 2 attempts escalates', () => {
    const first = model([...applied31(), attempt('2.2-E1', false, '3.1.address-of')])
    expect(first.objectives['3.1'].status).toBe('applying')
    expect(first.remediation).toBeNull()
    expect(first.decisions.at(-1)).toMatchObject({ kind: 'continue_practice', objective: '2.2', subSkill: '3.1.address-of' })
    const second = model([...applied31(), attempt('2.2-E1', false, '3.1.address-of'), attempt('2.2-M3', false, '3.1.address-of')])
    expect(second.remediation).toMatchObject({ stage: 'confirm', subSkill: '3.1.address-of', originActivityId: '2.2-M3' })
  })
  it('escalates on the second of the next 2 attempts too', () => {
    const m = model([...applied31(), attempt('2.2-E1', false, '3.1.address-of'), attempt('2.2-E2', true), attempt('2.2-E1', false, '3.1.address-of')])
    expect(m.remediation?.subSkill).toBe('3.1.address-of')
  })
  it('a 2.2 sub-skill founded on 3.1 counts as the same mistake', () => {
    const m = model([...applied31(), attempt('2.2-E2', false, '2.2.pass-address'), attempt('2.2-E1', false, '3.1.address-of')])
    expect(m.remediation?.subSkill).toBe('3.1.address-of')
  })
  it('the watch expires after 2 attempts without the mistake: a later recurrence is a first occurrence again', () => {
    const m = model([...applied31(), attempt('2.2-E1', false, '3.1.address-of'), attempt('2.2-E2', true), attempt('2.2-M1', true), attempt('2.2-E1', false, '3.1.address-of')])
    expect(m.remediation).toBeNull()
    expect(m.decisions.at(-1)).toMatchObject({ kind: 'continue_practice', subSkill: '3.1.address-of' })
  })
  it('attempts on other objectives neither escalate nor use up the watch', () => {
    const m = model([...applied31(), attempt('2.2-E1', false, '3.1.address-of'), attempt('1.6-E3', true), attempt('1.6-E4', true), attempt('2.2-E1', false, '3.1.address-of')])
    expect(m.remediation?.subSkill).toBe('3.1.address-of')
  })
})
