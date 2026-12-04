// Research recomputation (FR-CCA-12) against the hand-calculated dataset in tests/fixtures/research. Every expected value
// below comes from HAND_CALCULATION.md, counted by hand from the events; none was copied from the software's output.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isoTime, longRows, missingRows, parseCsv, recompute } from '../src/research/recompute'

const dir = join(import.meta.dirname, 'fixtures', 'research')
const events = parseCsv(readFileSync(join(dir, 'events.csv'), 'utf8'))
const synthetic = parseCsv(readFileSync(join(dir, 'synthetic.csv'), 'utf8')).map((r) => r.student_id)
// the fixtures were generated under release initial-207-hard-selected-1 and content 2026.12.2 (before the Phase 5 final
// corrections): their expected values are checked against those versions, as a researcher would recompute an export
const FIXTURE = { release: 'initial-207-hard-selected-1', contentVersion: '2026.12.2' }
const window = { from: '2026-12-01T00:00:00Z', to: '2026-12-10T00:00:00Z' }
const id = (x: string) => `00000000-0000-4000-8000-0000000000${x}`
const NA = { n: 0, d: 0, pct: null }

describe('reading the extraction files', () => {
  it('parses quoted CSV fields with doubled quotes and PostgreSQL timestamps', () => {
    expect(parseCsv('"a","b"\n"x ""y""","1,2"\n')).toEqual([{ a: 'x "y"', b: '1,2' }])
    expect(isoTime('2026-12-02 10:01:00+00')).toBe('2026-12-02T10:01:00.000Z')
    expect(isoTime('2026-12-02 18:01:00.5+08')).toBe('2026-12-02T10:01:00.500Z')
    expect(isoTime('not a time')).toBeNull()
    expect(events).toHaveLength(89)
  })
})

describe('hand-calculated dataset, measurement window 1–10 Dec 2026', () => {
  const { students, validation } = recompute({ ...FIXTURE, events, synthetic, window })
  const get = (x: string) => students.find((s) => s.student === id(x))!
  const a = get('0a'), b = get('0b'), c = get('0c'), d = get('0d'), e = get('0e')
  const rows = longRows(students)
  const row = (student: string, indicator: string, scope = '') => rows.find((r) => r.student === id(student) && r.indicator === indicator && r.scope === scope)!

  it('student A: primary indicators', () => {
    const fn = a.primary.scr.find((m) => m.module === 'functions')!
    expect(fn.all).toEqual({ n: 5, d: 6, pct: 83 })
    expect(fn.independent).toEqual({ n: 4, d: 5, pct: 80 })
    expect(fn.guided).toEqual({ n: 1, d: 1, pct: 100 })
    expect(a.primary.scr.find((m) => m.module === 'pointers')!.all).toEqual(NA)
    expect(a.primary.car).toEqual([{ objective: '1.1', activities: 6, withoutCriteria: 2, independent: { n: 4, d: 5, pct: 80 }, all: { n: 4, d: 5, pct: 80 } }])
    expect(a.primary.hlcr).toEqual({ n: 0, d: 1, pct: 0 })
    expect(a.primary.arc).toEqual({ unsuccessful: 4, completed: 5, value: 0.8 })
    expect(a.primary.rta).toMatchObject({ ...NA, available: false, notCounted: 0, pending: 0 })
  })

  it('student A: supplementary indicators', () => {
    const x = a.supplementary
    expect(x.independentCompletion).toEqual({ n: 4, d: 6, pct: 67 })
    expect(x.guidedVsIndependent).toEqual([{ objective: '1.1', attempted: 6, independent: { n: 4, d: 6, pct: 67 }, guided: { n: 1, d: 6, pct: 17 } }])
    expect(x.hintDependency).toEqual({ activities: 6, hints: 1, meanHints: 0.17, meanHighestLevel: 0.17, hintsAfterCompletion: 1 })
    expect(x.conceptual.diagnostic).toEqual({ n: 1, d: 3, pct: 33 })
    expect(x.conceptual.quickCheck).toEqual(NA)
    expect(x.conceptual.skillCheck).toMatchObject({ run: 1, runsRecorded: 2, runsCompleted: 2, presented: 3, correct: 1, incorrect: 1, skipped: 1, notPresented: 31 })
    expect(x.tracing).toEqual({ n: 5, d: 6, pct: 83, submissions: 2, missing: 0 })
    expect(x.errorCorrection).toEqual({ all: { n: 3, d: 5, pct: 60 }, seeded: { n: 1, d: 2, pct: 50 }, own: { n: 2, d: 3, pct: 67 } })
    expect(x.consistency).toEqual([{ objective: '1.1', distinctIndependent: 4, attempted: 6 }])
    expect(x.misconceptionRecurrence).toEqual([{ objective: '3.4', signature: 'subskill:3.4.ptr-levels', state: 'suspected', reinforcedAt: null, before: NA, after: null }])
    expect(x.skillIntegration.all).toEqual({ n: 1, d: 2, pct: 50 })
    expect(x.skillIntegration.byCategory.find((k) => k.category === 'IC-1')).toEqual({ category: 'IC-1', n: 1, d: 2, pct: 50 })
    expect(x.skillIntegration.byCategory.filter((k) => k.category !== 'IC-1').every((k) => k.d === 0 && k.pct === null)).toBe(true)
    expect(x.knowledgeTransfer).toEqual({ near: { n: 1, d: 1, pct: 100 }, far: { n: 0, d: 1, pct: 0 } })
    expect(x.abandonment).toEqual({ n: 1, d: 6, pct: 17 })
    expect(a.skillCheckRuns.map((r) => [r.run, r.correct, r.selected])).toEqual([[1, 1, true], [2, 3, false]])
  })

  it('student A: exact values in the long output', () => {
    expect(row('0a', 'SCR-All', 'functions')).toMatchObject({ n: '5', d: '6', value: '83.33', status: 'available' })
    expect(row('0a', 'CAR-All', '1.1')).toMatchObject({ n: '4', d: '5', value: '80' })
    expect(row('0a', 'ARC')).toMatchObject({ n: '4', d: '5', value: '0.8' })
    expect(row('0a', 'Independent Completion Rate')).toMatchObject({ value: '66.67' })
    expect(row('0a', 'Execution tracing accuracy')).toMatchObject({ n: '5', d: '6', value: '83.33' })
    expect(row('0a', 'Abandonment rate')).toMatchObject({ value: '16.67' })
    expect(row('0a', 'Conceptual understanding', 'skill check')).toMatchObject({ n: '1', d: '3', value: '33.33' })
    expect(row('0a', 'Conceptual understanding', 'skill check').note).toMatch(/run 1/)
    expect(row('0a', 'RTA', 'near')).toMatchObject({ value: '', status: 'not available' })
  })

  it('student B (missing records): every value is not available, never 0', () => {
    expect(b.primary.scr.every((m) => m.all.pct === null && m.independent.pct === null && m.guided.pct === null)).toBe(true)
    expect(b.primary.car).toEqual([])
    expect(b.primary.hlcr).toEqual(NA)
    expect(b.primary.arc).toEqual({ unsuccessful: 0, completed: 0, value: null })
    expect(b.primary.rta.available).toBe(false)
    expect(b.supplementary.independentCompletion).toEqual(NA)
    expect(b.supplementary.conceptual.skillCheck.run).toBeNull()
    expect(b.supplementary.tracing.pct).toBeNull()
    const own = rows.filter((r) => r.student === id('0b'))
    expect(own.length).toBeGreaterThan(0)
    expect(own.every((r) => r.status === 'not available' && r.value === '')).toBe(true)
  })

  it('student C: the unseen check after reinforcement is the near-transfer activity; RTA 1 of 1', () => {
    expect(c.transfers).toHaveLength(1)
    expect(c.transfers[0]).toMatchObject({ originActivityId: '2.2-E1', subSkill: '3.1.address-of', activityId: '2.2-E3', objective: '2.2', distance: 'near', eligible: true, completedIndependently: true })
    expect(c.primary.rta).toMatchObject({ n: 1, d: 1, pct: 100, available: true, notCounted: 0, pending: 0 })
    expect(c.supplementary.independentCompletion).toEqual({ n: 17, d: 17, pct: 100 })
    expect(c.primary.arc).toEqual({ unsuccessful: 2, completed: 17, value: 0.12 })
    expect(c.primary.hlcr).toEqual(NA)
    expect(row('0c', 'RTA', 'near')).toMatchObject({ n: '1', d: '1', value: '100', status: 'available' })
  })

  it('student D: a previously attempted activity used as the check is reported, not counted; zero retries is 0', () => {
    expect(d.transfers).toHaveLength(1)
    expect(d.transfers[0]).toMatchObject({ activityId: '2.2-E2', eligible: false, completedIndependently: true })
    expect(d.primary.rta).toMatchObject({ ...NA, available: false, notCounted: 1 })
    expect(row('0d', 'RTA', 'near').note).toMatch(/1 assignment\(s\) on an activity seen before not counted/)
    expect(d.primary.arc).toEqual({ unsuccessful: 0, completed: 15, value: 0 })
    expect(d.supplementary.independentCompletion).toEqual({ n: 15, d: 16, pct: 94 })
  })

  it('student E: zero performance is 0%, not "not available"', () => {
    expect(e.supplementary.tracing).toEqual({ n: 0, d: 6, pct: 0, submissions: 2, missing: 0 })
    const fn = e.primary.scr.find((m) => m.module === 'functions')!
    expect(fn.all).toEqual({ n: 0, d: 1, pct: 0 })
    expect(fn.independent).toEqual({ n: 0, d: 1, pct: 0 })
    expect(fn.guided).toEqual(NA)
    expect(e.supplementary.independentCompletion).toEqual({ n: 0, d: 1, pct: 0 })
    expect(e.primary.arc.value).toBeNull()
    expect(e.primary.car).toEqual([{ objective: '1.1', activities: 1, withoutCriteria: 1, independent: NA, all: NA }])
    expect(e.supplementary.errorCorrection).toEqual({ all: { n: 0, d: 1, pct: 0 }, seeded: NA, own: { n: 0, d: 1, pct: 0 } })
    expect(e.supplementary.abandonment).toEqual({ n: 0, d: 1, pct: 0 })
    expect(row('0e', 'Execution tracing accuracy')).toMatchObject({ value: '0', status: 'available' })
  })

  it('evidence validation: synthetic exclusion, window, version problems', () => {
    expect(students.map((s) => s.student)).toEqual(['0a', '0b', '0c', '0d', '0e'].map(id))
    expect(validation).toMatchObject({
      rows: 89, students: 5, syntheticStudentsExcluded: 1, syntheticEventsExcluded: 1, byCategory: { active: 88 }, duplicateEventIds: [],
      unreadableRows: 0, eventsAfterWindow: 1, eventsWithoutVersions: 1, eventsOfOtherReleases: 1, studentsWithMixedReleases: 1,
      attemptsNotServerReported: 0, attemptsOnUnknownActivities: 0, eventsWithSharedTimestamp: 0, deterministic: true,
    })
    const stamps = Object.entries(validation.versionStamps).sort((x, y) => y[1] - x[1])
    expect(stamps.map(([, n]) => n)).toEqual([85, 1, 1])
    expect(stamps[0][0]).toBe('initial-207-hard-selected-1 | engine-2026.12.4 | 2026.12.1 | pdm-appendixB-2026.12-1 | thresholds-2026.12-provisional-2')
    expect(validation.versionStamps.none).toBe(1)
    expect(students.some((s) => s.student === id('ff'))).toBe(false)
  })

  it('the missing-data report lists every unavailable value with its reason', () => {
    const missing = missingRows(rows)
    expect(missing.length).toBe(rows.filter((r) => r.value === '').length)
    expect(missing.every((r) => r.note.length > 0)).toBe(true)
    expect(missing.some((r) => r.student === id('0e') && r.indicator === 'ARC')).toBe(true)
  })
})

describe('the same dataset without a window', () => {
  it('includes the submission made after 10 Dec', () => {
    const a = recompute({ ...FIXTURE, events, synthetic }).students.find((s) => s.student === id('0a'))!
    expect(a.supplementary.independentCompletion).toEqual({ n: 5, d: 7, pct: 71 })
    expect(a.primary.scr.find((m) => m.module === 'functions')!.all).toEqual({ n: 6, d: 7, pct: 86 })
    expect(a.primary.arc).toEqual({ unsuccessful: 4, completed: 6, value: 0.67 })
  })
  it('reports duplicate event ids and unreadable rows instead of using them', () => {
    const broken = [...events, { ...events[3] }, { ...events[4], event_id: 'x', payload: '{not json' }]
    const { validation } = recompute({ ...FIXTURE, events: broken, synthetic })
    expect(validation.duplicateEventIds).toEqual([events[3].event_id])
    expect(validation.unreadableRows).toBe(1)
  })
  it('gives identical results when run again on the same input', () => {
    expect(JSON.stringify(recompute({ ...FIXTURE, events, synthetic, window }))).toBe(JSON.stringify(recompute({ ...FIXTURE, events, synthetic, window })))
  })
})
