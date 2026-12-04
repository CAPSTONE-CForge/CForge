// Phase 5 cases of the research recomputation, against tests/fixtures/research/events-phase5.csv. Every expected value
// comes from HAND_CALCULATION.md ("Phase 5 cases"), counted by hand from the listed events.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildModel, indexContent, primaryIndicators, researchSkillCheck, supplementaryIndicators } from '../src/adaptive'
import { buildCatalog } from '../src/content/server'
import { CAR_RESEARCH_OBJECTIVES, longRows, parseCsv, recompute } from '../src/research/recompute'
import { RELEASE_ID } from '../src/adaptive'
import { CONTENT_VERSION } from '../src/content/version'
import { THRESHOLDS, type ProgressEventDTO } from '../src/services/api/types'

const dir = join(import.meta.dirname, 'fixtures', 'research')
const events = parseCsv(readFileSync(join(dir, 'events-phase5.csv'), 'utf8'))
// the fixtures were generated under release initial-207-hard-selected-1 and content 2026.12.2 (before the Phase 5 final
// corrections): their expected values are checked against those versions, as a researcher would recompute an export
const FIXTURE = { release: 'initial-207-hard-selected-1', contentVersion: '2026.12.2' }
const window = { from: '2026-12-01T00:00:00Z', to: '2026-12-10T00:00:00Z' }
const id = (x: string) => `00000000-0000-4000-8000-0000000000${x}`
const NA = { n: 0, d: 0, pct: null }
const { students, validation } = recompute({ ...FIXTURE, events, synthetic: [], window })
const rows = longRows(students)
const row = (s: string, indicator: string, scope = '') => rows.find((r) => r.student === id(s) && r.indicator === indicator && r.scope === scope)!
const F = students.find((s) => s.student === id('f1'))!
const G = students.find((s) => s.student === id('f2'))!

describe('student F: CAR on the criteria recorded per submission', () => {
  it('CAR pools satisfied ÷ applicable criteria on final submissions; a submission without recorded criteria is left out', () => {
    expect(F.primary.car).toEqual([
      { objective: '1.1', activities: 3, withoutCriteria: 1, independent: { n: 5, d: 6, pct: 83 }, all: { n: 5, d: 6, pct: 83 } },
      { objective: '3.1', activities: 3, withoutCriteria: 0, independent: { n: 4, d: 5, pct: 80 }, all: { n: 7, d: 8, pct: 88 } },
    ])
    expect(row('f1', 'CAR-All', '3.1')).toMatchObject({ n: '7', d: '8', value: '87.5', status: 'available' })
    expect(row('f1', 'CAR-All', '1.1').note).toMatch(/1 of 3 attempted activities recorded no rubric criteria and are not counted/)
  })
  it('a pass with a supplementary criterion unmet is completed (1.1-E2: 1 of 2 criteria), and all tests passing without a mandatory criterion is not (3.1-E3)', () => {
    const e2 = F.activities.find((a) => a.id === '1.1-E2')!
    const e3 = F.activities.find((a) => a.id === '3.1-E3')!
    expect(e2).toMatchObject({ completed: true, independentlyCompleted: true, satisfied: 1, applicable: 2 })
    expect(e3).toMatchObject({ completed: false, testsPassed: 2, testsTotal: 2, satisfied: 2, applicable: 3 })
  })
  it('SCR, ARC, independent completion, tracing (memory predictions), hint dependency', () => {
    expect(F.primary.scr.find((m) => m.module === 'functions')).toMatchObject({ all: { n: 3, d: 3, pct: 100 }, independent: { n: 3, d: 3, pct: 100 }, guided: NA })
    expect(F.primary.scr.find((m) => m.module === 'pointers')).toMatchObject({ all: { n: 2, d: 3, pct: 67 }, independent: { n: 1, d: 2, pct: 50 }, guided: { n: 1, d: 1, pct: 100 } })
    expect(F.primary.hlcr).toEqual(NA)
    expect(F.primary.arc).toEqual({ unsuccessful: 2, completed: 5, value: 0.4 })
    expect(F.supplementary.independentCompletion).toEqual({ n: 4, d: 6, pct: 67 })
    expect(F.supplementary.tracing).toEqual({ n: 3, d: 4, pct: 75, submissions: 2, missing: 0 })
    expect(F.supplementary.hintDependency).toMatchObject({ activities: 6, hints: 1, meanHints: 0.17, meanHighestLevel: 0.17 })
    expect(F.supplementary.errorCorrection).toEqual({ all: { n: 3, d: 4, pct: 75 }, seeded: { n: 1, d: 1, pct: 100 }, own: { n: 2, d: 3, pct: 67 } })
  })
})

describe('student G: a progress reset', () => {
  it('research values include the evidence before and after the reset; an activity attempted on both sides counts once', () => {
    expect(G.resets).toEqual(['2026-12-08T08:04:00.000Z'])
    expect(G.activities.map((a) => a.id).sort()).toEqual(['1.1-E2', '1.1-H2', '1.1-M1', '1.1-M2'])
    expect(G.activities.find((a) => a.id === '1.1-E2')).toMatchObject({ submissions: 2, completed: true, independentlyCompleted: true, unsuccessfulBeforeSuccess: 1, satisfied: 2, applicable: 2 })
    // first success before the reset; the final submission (after it) decides CAR; the failure after completion is no retry
    expect(G.activities.find((a) => a.id === '1.1-H2')).toMatchObject({ submissions: 2, completed: true, independentlyCompleted: true, unsuccessfulBeforeSuccess: 0, satisfied: 1, applicable: 2 })
    expect(G.primary.scr.find((m) => m.module === 'functions')).toMatchObject({ all: { n: 4, d: 4, pct: 100 }, independent: { n: 3, d: 3, pct: 100 }, guided: { n: 1, d: 1, pct: 100 } })
    expect(G.primary.car).toEqual([{ objective: '1.1', activities: 4, withoutCriteria: 0, independent: { n: 5, d: 6, pct: 83 }, all: { n: 9, d: 10, pct: 90 } }])
    expect(G.primary.hlcr).toEqual({ n: 1, d: 1, pct: 100 })
    expect(G.primary.arc).toEqual({ unsuccessful: 2, completed: 4, value: 0.5 })
    expect(G.supplementary.independentCompletion).toEqual({ n: 3, d: 4, pct: 75 })
    expect(G.supplementary.hintDependency).toMatchObject({ activities: 4, hints: 1, meanHints: 0.25, meanHighestLevel: 0.25 })
    expect(G.supplementary.abandonment).toEqual({ n: 0, d: 4, pct: 0 })
  })
  it('skill check: the first completed run in the window (before the reset) is used; runs renumbered in time order', () => {
    expect(G.skillCheckRuns.map((r) => [r.run, r.correct, r.presented, r.selected])).toEqual([[1, 1, 2, true], [2, 2, 2, false]])
    expect(G.supplementary.conceptual.skillCheck).toMatchObject({ run: 1, runsRecorded: 2, runsCompleted: 2, presented: 2, correct: 1, incorrect: 1, skipped: 0 })
    expect(G.supplementary.conceptual.diagnostic).toEqual({ n: 1, d: 2, pct: 50 })
  })
  it('the app (operational) keeps only what follows the reset', () => {
    const c = indexContent(buildCatalog())
    const evs = events.filter((r) => r.student_id === id('f2')).map((r) => ({ id: r.event_id, studentId: r.student_id, ts: new Date(r.ts.replace(' ', 'T').replace('+00', 'Z')).toISOString(), schemaVersion: 1, type: r.type, payload: JSON.parse(r.payload) }) as ProgressEventDTO)
    const m = buildModel(evs, c, THRESHOLDS)
    const p = primaryIndicators(m, c, window)
    expect(p.scr.find((x) => x.module === 'functions')!.all).toEqual({ n: 2, d: 3, pct: 67 })
    expect(p.hlcr).toEqual({ n: 0, d: 1, pct: 0 })
    expect(p.arc).toEqual({ unsuccessful: 1, completed: 2, value: 0.5 })
    expect(p.car[0].all).toEqual({ n: 5, d: 6, pct: 83 })
    expect(researchSkillCheck(m, c, window)).toMatchObject({ run: 1, correct: 2, presented: 2 })
    expect(supplementaryIndicators(m, c, window).conceptual.diagnostic).toEqual({ n: 2, d: 2, pct: 100 })
  })
  it('the RTA and long rows mention the reset for interpretation', () => {
    expect(row('f2', 'RTA', 'near').note).toMatch(/1 progress reset\(s\): evidence before and after counted/)
  })
})

describe('research scope of CAR (Proposal Table 22: technical subtopics; SO 3.5, 3.6)', () => {
  // one student, three independent first-try passes under the current release and content version, with recorded criteria:
  // 1.1-E2 (technical) 2 of 2, 3.6-E1 (integrated, listed in Table 22) 1 of 2, 1.8-E2 (integrated, not listed) 2 of 3
  const versions = { software: 'dev', engine: 'engine-2026.12.5', content: CONTENT_VERSION, release: RELEASE_ID, model: 'pdm-appendixB-2026.12-1', thresholds: 'thresholds-2026.12-provisional-2' }
  const student = id('c1')
  const evs: Record<string, string>[] = []
  const add = (k: number, type: string, payload: object, by = 'client') => evs.push({ event_id: `30000000-0000-4000-8000-0000000000${String(k).padStart(2, '0')}`, student_id: student, ts: `2026-12-04 09:${String(k).padStart(2, '0')}:00+00`, type, category: 'active', release_id: RELEASE_ID, reported_by: by, payload: JSON.stringify({ ...payload, provenance: { reportedBy: by, versions } }) })
  const attempt = (k: number, activityId: string, objective: string, checksPassed: number, checksTotal: number) => {
    add(k, 'activity_opened', { activityId, visitId: `v-${activityId}` })
    add(k + 1, 'attempt', { submissionHash: `${activityId}:1`, evaluationId: `ev-${activityId}`, activityId, objective, difficulty: 'easy', kind: 'code', context: 'practice', submissionNo: 1, passed: true, compiled: true, testsPassed: 2, testsTotal: 2, checksPassed, checksTotal, passedSkills: [], failedSkills: [], diagnosis: { status: 'none', subSkill: null, objective: null, signal: null, reason: '', evidence: {}, candidates: [] }, assistance: { hintMax: 0, visualizerBeforePass: false, revealed: false } }, 'server')
  }
  attempt(10, '1.1-E2', '1.1', 2, 2)
  attempt(20, '3.6-E1', '3.6', 1, 2)
  attempt(30, '1.8-E2', '1.8', 2, 3)
  const r = recompute({ events: evs, synthetic: [], window })
  const car = longRows(r.students).filter((x) => x.indicator.startsWith('CAR-All'))

  it('the research objectives are the 17 technical subtopics and SO 3.6', () => {
    expect([...CAR_RESEARCH_OBJECTIVES].sort()).toEqual(['1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '2.1', '2.2', '2.3', '2.4', '2.5', '2.6', '3.1', '3.2', '3.3', '3.4', '3.5', '3.6'])
    expect(r.validation).toMatchObject({ eventsOfOtherReleases: 0, attemptsOfOtherContentVersions: 0, eventsWithoutVersions: 0 })
  })
  it('CAR is computed for every attempted objective (operational use unchanged); objectives outside the scope are labelled operational', () => {
    expect(r.students[0].primary.car.map((o) => [o.objective, o.all])).toEqual([
      ['1.1', { n: 2, d: 2, pct: 100 }], ['1.8', { n: 2, d: 3, pct: 67 }], ['3.6', { n: 1, d: 2, pct: 50 }],
    ])
    expect(car.map((x) => [x.indicator, x.scope, x.value])).toEqual([
      ['CAR-All', '1.1', '100'], ['CAR-All (operational)', '1.8', '66.67'], ['CAR-All', '3.6', '50'],
    ])
    expect(car[1].note).toMatch(/operational only .*outside the research CAR scope/)
    expect(car[0].note).not.toMatch(/operational/)
  })
})

describe('evidence validation of the Phase 5 file', () => {
  it('counts resets, students with resets and attempts evaluated under another content version', () => {
    expect(validation).toMatchObject({
      rows: 25, students: 2, progressResets: 1, studentsWithResets: 1,
      attemptContentVersions: { '2026.12.2': 14, '2026.12.1': 1 }, attemptsOfOtherContentVersions: 1,
      eventsWithoutVersions: 0, eventsOfOtherReleases: 0, attemptsNotServerReported: 0, deterministic: true,
    })
  })
  it('the original dataset: student D (all 14 pool activities opened before the check) is an exhausted pool, with its reason', () => {
    const base = parseCsv(readFileSync(join(dir, 'events.csv'), 'utf8'))
    const d = recompute({ ...FIXTURE, events: base, synthetic: [], window }).students.find((s) => s.student === id('0d'))!
    expect(d.transfers[0]).toMatchObject({ activityId: '2.2-E2', eligible: false, unseenAtAssignment: 0, reason: 'pool exhausted: every released practice activity of the sub-skill had been seen before the check fell due' })
    expect(d.primary.rta).toMatchObject({ ...NA, available: false, notCounted: 1, exhausted: 1 })
    const c = recompute({ ...FIXTURE, events: base, synthetic: [], window }).students.find((s) => s.student === id('0c'))!
    expect(c.transfers[0]).toMatchObject({ eligible: true, exercisesSubSkill: true, reason: null })
  })
  it('CAR with no recorded rubric criteria is "not available" with its reason, never 0 and never 100 (student E)', () => {
    const base = parseCsv(readFileSync(join(dir, 'events.csv'), 'utf8'))
    const e = longRows(recompute({ ...FIXTURE, events: base, synthetic: [], window }).students).filter((r) => r.student === id('0e') && r.indicator === 'CAR-All')
    expect(e).toEqual([expect.objectContaining({ scope: '1.1', n: '0', d: '0', value: '', status: 'not available', note: expect.stringMatching(/^not available: none of the 1 attempted activities recorded rubric criteria/) })])
  })
})
