// Research recomputation of the indicators from the raw evidence log (SRS FR-CCA-12, NFR-REL-07; proposal Evaluation B).
// Input: the CSV of controlled-extraction query 1 (operational events) and of query 7 (synthetic test accounts).
// Every student's log is folded by the same engine the system runs (buildModel, per segment between progress resets, merged
// by researchModel: research keeps eligible evidence before and after a reset, the app shows only what follows the last
// one), then the same indicator functions the app shows are applied (primaryIndicators, supplementaryIndicators). Nothing
// is written to any database.
// Not grading-service runtime code: used by scripts/recompute-indicators.ts and its tests only.
import { activityRecords, indexContent, inWindow, primaryIndicators, RELEASE_ID, researchModel, researchSkillCheck, supplementaryIndicators, transferAssignments, type MeasurementWindow, type Ratio } from '../adaptive'
import { CONTENT_VERSION } from '../content/version'
import { buildCatalog } from '../content/server'
import { THRESHOLDS, type ProgressEventDTO } from '../services/api/types'

/** RFC 4180 CSV (quoted fields, doubled quotes, newlines inside quotes), as the extraction tooling writes it. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = [], field = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(field); field = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field); field = ''
      if (row.length > 1 || row[0] !== '') rows.push(row)
      row = []
    } else field += ch
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row) }
  const [header, ...body] = rows
  if (!header) return []
  return body.map((r) => Object.fromEntries(header.map((h, k) => [h, r[k] ?? ''])))
}

/** PostgreSQL text timestamps ("2026-12-03 10:39:08.562+00") and ISO strings, as ISO UTC; null when unreadable. */
export function isoTime(text: string): string | null {
  const t = text.trim().replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00').replace(/([+-]\d\d)(\d\d)$/, '$1:$2')
  const ms = Date.parse(t)
  return Number.isNaN(ms) ? null : new Date(ms).toISOString()
}

export type RecomputeInput = { events: Record<string, string>[]; synthetic: string[]; window?: MeasurementWindow; release?: string; contentVersion?: string }

/** Problems found in the evidence, per student or overall. They are reported, never silently corrected. */
export type Validation = {
  rows: number
  students: number
  syntheticStudentsExcluded: number
  syntheticEventsExcluded: number
  byCategory: Record<string, number>
  byType: Record<string, number>
  duplicateEventIds: string[]
  unreadableRows: number
  eventsAfterWindow: number
  eventsWithoutVersions: number
  eventsOfOtherReleases: number
  attemptsNotServerReported: number
  attemptsOnUnknownActivities: number
  /** Events of one student that share a timestamp with another of that student's events: their relative order is the
   *  order of the extraction file (the fold keeps input order for ties). */
  eventsWithSharedTimestamp: number
  /** Events per version stamp `release | engine | content | model | thresholds` ("none" when the event has no stamp). */
  versionStamps: Record<string, number>
  /** Students whose folded events carry more than one release (or stamped and unstamped events). */
  studentsWithMixedReleases: number
  /** Attempts per content version ("none" without a stamp). Rubric criteria are recorded per submission under its content
   *  version; attempts of another version than the expected one followed other criteria (not comparable for CAR). */
  attemptContentVersions: Record<string, number>
  attemptsOfOtherContentVersions: number
  /** Progress resets in the folded events, and the students who reset: research values include the evidence before and
   *  after each reset (researchModel); flagged for interpretation. */
  progressResets: number
  studentsWithResets: number
  deterministic: boolean
}

export type StudentResult = {
  student: string
  events: number
  releases: string[]
  /** Times of the student's progress resets (research values span them; the app shows only what follows the last one). */
  resets: string[]
  primary: ReturnType<typeof primaryIndicators>
  supplementary: ReturnType<typeof supplementaryIndicators>
  activities: ReturnType<typeof activityRecords>
  transfers: ReturnType<typeof transferAssignments>
  skillCheckRuns: { run: number; completedAt: string | null; inWindow: boolean; presented: number; correct: number; incorrect: number; skipped: number; selected: boolean }[]
}

let content: ReturnType<typeof indexContent> | null = null
const engineContent = () => (content ??= indexContent(buildCatalog()))

export function recompute(input: RecomputeInput): { students: StudentResult[]; validation: Validation } {
  const c = engineContent()
  const release = input.release ?? RELEASE_ID
  const contentVersion = input.contentVersion ?? CONTENT_VERSION
  const w = input.window
  const synthetic = new Set(input.synthetic.map((s) => s.trim()).filter(Boolean))
  const v: Validation = {
    rows: input.events.length, students: 0, syntheticStudentsExcluded: 0, syntheticEventsExcluded: 0, byCategory: {}, byType: {},
    duplicateEventIds: [], unreadableRows: 0, eventsAfterWindow: 0, eventsWithoutVersions: 0, eventsOfOtherReleases: 0,
    attemptsNotServerReported: 0, attemptsOnUnknownActivities: 0, eventsWithSharedTimestamp: 0, versionStamps: {}, studentsWithMixedReleases: 0, attemptContentVersions: {}, attemptsOfOtherContentVersions: 0, progressResets: 0, studentsWithResets: 0, deterministic: true,
  }
  const seen = new Set<string>()
  const byStudent = new Map<string, ProgressEventDTO[]>()
  const syntheticSeen = new Set<string>()
  for (const r of input.events) {
    const ts = isoTime(r.ts ?? '')
    let payload: unknown
    try { payload = JSON.parse(r.payload ?? '') } catch { payload = undefined }
    if (!r.event_id || !r.student_id || !r.type || !ts || !payload || typeof payload !== 'object') { v.unreadableRows++; continue }
    if (seen.has(r.event_id)) { v.duplicateEventIds.push(r.event_id); continue }
    seen.add(r.event_id)
    if (synthetic.has(r.student_id)) { v.syntheticEventsExcluded++; syntheticSeen.add(r.student_id); continue }
    v.byCategory[r.category || 'unlabelled'] = (v.byCategory[r.category || 'unlabelled'] ?? 0) + 1
    v.byType[r.type] = (v.byType[r.type] ?? 0) + 1
    // the state at the end of the window: later events are not folded
    if (w?.to && Date.parse(ts) >= Date.parse(w.to)) { v.eventsAfterWindow++; continue }
    const p = payload as Record<string, any>
    const vs = p.provenance?.versions
    const stamp = vs ? [vs.release, vs.engine, vs.content, vs.model, vs.thresholds].map((x) => x ?? '?').join(' | ') : 'none'
    v.versionStamps[stamp] = (v.versionStamps[stamp] ?? 0) + 1
    if (!r.release_id) v.eventsWithoutVersions++
    else if (r.release_id !== release) v.eventsOfOtherReleases++
    if (r.type === 'attempt') {
      if (p.provenance?.reportedBy !== 'server') v.attemptsNotServerReported++
      if (!c.activities[p.activityId]) v.attemptsOnUnknownActivities++
      const cv = vs?.content ?? 'none'
      v.attemptContentVersions[cv] = (v.attemptContentVersions[cv] ?? 0) + 1
      if (cv !== contentVersion) v.attemptsOfOtherContentVersions++
    }
    const ev = { id: r.event_id, studentId: r.student_id, ts, schemaVersion: 1, type: r.type, payload: p } as ProgressEventDTO
    const list = byStudent.get(r.student_id)
    if (list) list.push(ev)
    else byStudent.set(r.student_id, [ev])
  }
  v.syntheticStudentsExcluded = syntheticSeen.size
  v.students = byStudent.size
  const students = [...byStudent].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([student, events]) => {
    const times = new Map<string, number>()
    for (const e of events) times.set(e.ts, (times.get(e.ts) ?? 0) + 1)
    for (const n of times.values()) if (n > 1) v.eventsWithSharedTimestamp += n
    const rm = researchModel(events, c, THRESHOLDS)
    const model = rm.model
    if (rm.resets.length) { v.progressResets += rm.resets.length; v.studentsWithResets++ }
    const result = {
      student,
      events: events.length,
      releases: [...new Set(events.map((e) => (e.payload as any)?.provenance?.versions?.release ?? 'none'))].sort(),
      resets: rm.resets,
      primary: primaryIndicators(model, c, w),
      supplementary: supplementaryIndicators(model, c, w),
      activities: activityRecords(model, c, w),
      transfers: transferAssignments(model, w, c),
      skillCheckRuns: [] as StudentResult['skillCheckRuns'],
    }
    const selected = researchSkillCheck(model, c, w).run
    result.skillCheckRuns = model.diagnosticRuns.map((r) => ({
      run: r.run, completedAt: r.completedAt ?? null, inWindow: inWindow(r.completedAt, w) && r.responses.every((x) => inWindow(x.ts, w)),
      presented: r.responses.length, correct: r.responses.filter((x) => x.correct).length, incorrect: r.responses.filter((x) => !x.correct && !x.skipped).length,
      skipped: r.responses.filter((x) => x.skipped).length, selected: r.run === selected,
    }))
    if (result.releases.length > 1) v.studentsWithMixedReleases++
    // FR-CPR-06 / NFR-REL-07: recomputing from the same log gives identical results
    const again = researchModel(events.map((e) => structuredClone(e)), c, THRESHOLDS).model
    if (JSON.stringify(primaryIndicators(again, c, w)) !== JSON.stringify(result.primary) || JSON.stringify(supplementaryIndicators(again, c, w)) !== JSON.stringify(result.supplementary)) v.deterministic = false
    return result
  })
  return { students, validation: v }
}

/** One row per indicator value: `value` is empty and `status` is "not available" when it cannot be computed. */
/** Research scope of CAR (Proposal, Table 22, CAR row, "Applicable SOs": "Technical subtopics; SO 3.5, 3.6"). The
 *  technical subtopics are SO 1.1–1.6, 2.1–2.6 and 3.1–3.5 (SRS glossary, "Specific Objective"; Proposal: "17 technical
 *  subtopics"), so the research CAR covers those 17 objectives and SO 3.6. CAR is still computed for every objective
 *  with rubric criteria, because the app uses it operationally (mastery, Learning Analytics, the 70% condition of
 *  Independent Competency Verification, Table 17). The other objectives (1.7, 1.8, 2.7, 2.8, 3.7) are reported under
 *  separate indicator names marked "(operational)", so a research dataset filtered on "CAR-Independent" / "CAR-All"
 *  holds exactly the Proposal's scope. */
export const CAR_RESEARCH_OBJECTIVES: readonly string[] = (() => {
  const objectives = engineContent().objectives
  return Object.keys(objectives).filter((o) => objectives[o as keyof typeof objectives].kind === 'technical' || o === '3.6')
})()
export const CAR_OPERATIONAL_NOTE = 'operational only (mastery, Learning Analytics, verification): outside the research CAR scope of the Proposal (Table 22: technical subtopics; SO 3.5, 3.6)'

export type LongRow = { student: string; indicator: string; scope: string; n: string; d: string; value: string; status: string; note: string }

const NA_NOTE = 'denominator is zero: nothing in scope'
const exact = (r: Ratio) => (r.d ? String(Math.round((r.n / r.d) * 10000) / 100) : '')
function ratioRow(student: string, indicator: string, scope: string, r: Ratio, note = '', naNote = NA_NOTE): LongRow {
  return { student, indicator, scope, n: String(r.n), d: String(r.d), value: exact(r), status: r.d ? 'available' : 'not available', note: r.d ? note : naNote }
}
function meanRow(student: string, indicator: string, scope: string, total: number, d: number, value: number | null, note = ''): LongRow {
  return { student, indicator, scope, n: String(total), d: String(d), value: value === null ? '' : String(value), status: value === null ? 'not available' : 'available', note: value === null ? NA_NOTE : note }
}

/** Every value that is not available, with its reason: the missing-data report. */
export const missingRows = (rows: LongRow[]) => rows.filter((r) => r.status === 'not available')

export function longRows(results: StudentResult[]): LongRow[] {
  const out: LongRow[] = []
  for (const r of results) {
    const s = r.student, p = r.primary, x = r.supplementary
    for (const m of p.scr) {
      out.push(ratioRow(s, 'SCR-Independent', m.module, m.independent, 'percent; completed ÷ attempted, over activities attempted without assistance'))
      out.push(ratioRow(s, 'SCR-Guided', m.module, m.guided, 'percent; completed ÷ attempted, over activities attempted with assistance'))
      out.push(ratioRow(s, 'SCR-All', m.module, m.all, 'percent'))
    }
    for (const o of p.car) {
      const crit = `percent; rubric criteria recorded on the final submission${o.withoutCriteria ? `; ${o.withoutCriteria} of ${o.activities} attempted activities recorded no rubric criteria and are not counted` : ''}`
      // not available: say why (never 0, never 100): no recorded criteria at all, or none on independent attempts
      const none = o.withoutCriteria === o.activities ? `not available: none of the ${o.activities} attempted activities recorded rubric criteria (evaluated before criteria were recorded, or without applicable criteria)` : NA_NOTE
      // same values and missing-data reasons in both scopes; only the name and the note tell a research value from an operational one
      const research = CAR_RESEARCH_OBJECTIVES.includes(o.objective)
      const name = (n: string) => (research ? n : `${n} (operational)`)
      const tag = (r: LongRow): LongRow => (research ? r : { ...r, note: `${r.note}; ${CAR_OPERATIONAL_NOTE}` })
      out.push(tag(ratioRow(s, name('CAR-Independent'), o.objective, o.independent, crit, o.withoutCriteria === o.activities ? none : 'not available: no activity of this objective with recorded rubric criteria was attempted independently')))
      out.push(tag(ratioRow(s, name('CAR-All'), o.objective, o.all, crit, none)))
    }
    out.push(ratioRow(s, 'HLCR', '', p.hlcr, 'percent'))
    out.push(meanRow(s, 'ARC', '', p.arc.unsuccessful, p.arc.completed, p.arc.value, 'unsuccessful submissions before the first success per completed activity; read with the abandonment rate'))
    const rtaExtra = `${p.rta.notCounted ? `; ${p.rta.notCounted} assignment(s) on an activity seen before not counted` : ''}${p.rta.pending ? '; 1 check due, not yet tried (not counted)' : ''}${p.rta.exhausted ? `; ${p.rta.exhausted} cycle(s) with an exhausted pool (no unseen activity of the sub-skill left)` : ''}${r.resets.length ? `; ${r.resets.length} progress reset(s): evidence before and after counted` : ''}`
    if (p.rta.available) out.push({ ...ratioRow(s, 'RTA', 'near', p.rta, 'percent; unseen check after reinforcement completed independently'), note: `percent; unseen check after reinforcement completed independently${rtaExtra}` })
    else out.push({ student: s, indicator: 'RTA', scope: 'near', n: String(p.rta.n), d: String(p.rta.d), value: '', status: 'not available', note: `${p.rta.reason}${rtaExtra}` })
    out.push(ratioRow(s, 'Independent Completion Rate', '', x.independentCompletion, 'percent'))
    for (const o of x.guidedVsIndependent) {
      out.push(ratioRow(s, 'Independent successes', o.objective, o.independent, 'percent of attempted activities'))
      out.push(ratioRow(s, 'Guided successes', o.objective, o.guided, 'percent of attempted activities'))
    }
    const h = x.hintDependency
    out.push(meanRow(s, 'Hint dependency: mean hints', '', h.hints, h.activities, h.meanHints, `hint requests per attempted activity, up to its first success${h.hintsAfterCompletion ? `; ${h.hintsAfterCompletion} asked after completion not counted` : ''}`))
    out.push(meanRow(s, 'Hint dependency: mean highest level', '', h.hints, h.activities, h.meanHighestLevel, 'n = hint requests; an activity without hints counts as level 0'))
    out.push(ratioRow(s, 'Conceptual understanding', 'all', x.conceptual.all, 'percent'))
    const sc = x.conceptual.skillCheck
    if (sc.run === null) out.push({ student: s, indicator: 'Conceptual understanding', scope: 'skill check', n: '', d: '', value: '', status: 'not available', note: `${sc.reason} (${sc.runsCompleted} completed of ${sc.runsRecorded} recorded runs)` })
    else out.push(ratioRow(s, 'Conceptual understanding', 'skill check', x.conceptual.diagnostic, `percent; run ${sc.run} (first completed in the window, of ${sc.runsCompleted} completed); ${sc.correct} correct, ${sc.incorrect} incorrect, ${sc.skipped} skipped (presented), ${sc.notPresented} not presented (not counted)`))
    out.push(ratioRow(s, 'Conceptual understanding', 'quick check', x.conceptual.quickCheck, 'percent'))
    out.push(ratioRow(s, 'Execution tracing accuracy', '', x.tracing, `percent over ${x.tracing.submissions} submissions${x.tracing.missing ? `; ${x.tracing.missing} recorded without prediction counts excluded` : ''}`))
    out.push(ratioRow(s, 'Error correction ability', 'all', x.errorCorrection.all, 'percent'))
    out.push(ratioRow(s, 'Error correction ability', 'seeded', x.errorCorrection.seeded, 'percent'))
    out.push(ratioRow(s, 'Error correction ability', 'own', x.errorCorrection.own, 'percent'))
    for (const o of x.consistency) out.push({ student: s, indicator: 'Performance consistency', scope: o.objective, n: String(o.distinctIndependent), d: String(o.attempted), value: String(o.distinctIndependent), status: 'available', note: 'distinct activities completed independently (d = attempted activities)' })
    for (const m of x.misconceptionRecurrence) {
      const scope = `${m.objective} ${m.signature}`
      out.push(ratioRow(s, 'Misconception recurrence: before reinforcement', scope, m.before, 'percent of opportunities'))
      if (m.after) out.push(ratioRow(s, 'Misconception recurrence: after reinforcement', scope, m.after, 'percent of opportunities'))
      else out.push({ student: s, indicator: 'Misconception recurrence: after reinforcement', scope, n: '', d: '', value: '', status: 'not available', note: 'the signature was not reinforced in the window' })
    }
    out.push(ratioRow(s, 'Skill integration performance', 'all', x.skillIntegration.all, 'percent'))
    for (const cat of x.skillIntegration.byCategory) out.push(ratioRow(s, 'Skill integration performance', cat.category, cat, 'percent'))
    out.push(ratioRow(s, 'Knowledge transfer', 'near', x.knowledgeTransfer.near, 'percent; integrated challenges (the practice tasks with a recorded distance)'))
    out.push(ratioRow(s, 'Knowledge transfer', 'far', x.knowledgeTransfer.far, 'percent; integrated challenges (the practice tasks with a recorded distance)'))
    out.push(ratioRow(s, 'Abandonment rate', '', x.abandonment, 'percent'))
  }
  return out
}

const cell = (v: string | number | boolean | null) => {
  const t = v === null ? '' : String(v)
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}
export function toCsv(rows: Record<string, string | number | boolean | null>[], header: string[]): string {
  return [header.join(','), ...rows.map((r) => header.map((h) => cell(r[h] ?? null)).join(','))].join('\n') + '\n'
}
