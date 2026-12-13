// FR-LA-03: Learning Analytics aggregated by objective, module, learning mode, difficulty and time.
// The indicator functions of queries.ts are reused unchanged on a copy of the model narrowed to the scope; formulas,
// benchmarks and eligibility rules stay theirs. Nothing here changes a status, a record or a decision.
import type { Difficulty, ModuleId, ObjectiveId } from '../services/api/types'
import { activityRecords, evidence, functionalCorrectness, inWindow, primaryIndicators, supplementaryIndicators } from './queries'
import type { AttemptView, EngineContent, LearnerModel } from './types'

/** The four learning modes. A submission's mode is the context it was recorded in; integrated challenges are counted
 *  separately (an integrated challenge is only ever "challenge"; integrated performance objectives stay in their modes). */
export type LearningMode = 'practice' | 'verification' | 'reinforcement' | 'challenge'
export const LEARNING_MODES: [LearningMode, string][] = [
  ['practice', 'Practice'],
  ['verification', 'Independent Competency Verification'],
  ['reinforcement', 'Reinforcement'],
  ['challenge', 'Integrated Programming Challenges'],
]
export function modeOf(a: AttemptView, c: EngineContent): LearningMode {
  if (c.activities[a.activityId]?.challenge) return 'challenge'
  // remediation, integration practice and the resumed interrupted activity are the reinforcement cycle
  return a.context === 'practice' ? 'practice' : a.context === 'verification' ? 'verification' : 'reinforcement'
}

/** An aggregation scope; a missing field means "all". `from` / `to` as in MeasurementWindow (from inclusive, to exclusive). */
export type Scope = { module?: ModuleId; objective?: ObjectiveId; difficulty?: Difficulty; mode?: LearningMode; from?: string; to?: string }
export const isFiltered = (s: Scope) => Object.values(s).some((v) => v !== undefined && v !== '')

const fitsObjective = (c: EngineContent, o: ObjectiveId, s: Scope) => (!s.module || c.objectives[o]?.module === s.module) && (!s.objective || o === s.objective)
/** A submission is in scope when its activity, its recorded mode and its time all match. */
export const inScope = (a: AttemptView, c: EngineContent, s: Scope) => {
  const act = c.activities[a.activityId]
  return !!act && fitsObjective(c, act.objective, s) && (!s.difficulty || act.difficulty === s.difficulty) && (!s.mode || modeOf(a, c) === s.mode) && inWindow(a.ts, s)
}

export type Period = 'all' | 'today' | '7d' | '30d' | 'custom'
/** A period's bounds in local calendar days: Today from midnight; the last 7 and 30 days include today; a custom range
 *  covers its start and end dates whole (either may be left open). Null when the start is after the end. */
export function periodBounds(p: Period, now: Date, start = '', end = ''): { from?: string; to?: string } | null {
  const day = (d: Date, k = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + k).toISOString()
  if (p === 'today') return { from: day(now) }
  if (p === '7d') return { from: day(now, -6) }
  if (p === '30d') return { from: day(now, -29) }
  if (p !== 'custom') return {}
  const parse = (x: string) => { const d = new Date(`${x}T00:00`); return x && !Number.isNaN(d.getTime()) ? d : null } // yyyy-mm-dd, local
  const a = parse(start), b = parse(end)
  if (a && b && a > b) return null
  return { from: a ? day(a) : undefined, to: b ? day(b, 1) : undefined }
}

/** The indicators and evidence of one scope.
 *  - Activity-level indicators (SCR, CAR, HLCR, ARC, the activity-level supplementary ones) count the activities attempted
 *    in scope: a submission that decides the activity (up to its first success; any when it was never completed) is in
 *    scope. Each such activity is classified on its whole history up to the end of the scope, so a success, help or retries
 *    before the period still decide it: an earlier-seen activity is never "unseen", an assisted one never independent.
 *  - Submission-level measures (tracing, functional correctness, misconception opportunities, response time, identical
 *    resubmissions, the history) use the submissions in scope only.
 *  - RTA keeps transfer assignments whose recorded try is in scope; eligibility (unseen at assignment) uses the full record.
 *  - Skill-check items count only for all learning modes and all difficulties (no mode or level is recorded for them), by
 *    objective, using the D15 run rule inside the period; quick-check items record no objective, so they count only for
 *    all modules, objectives and difficulties, in all modes or Reinforcement. */
export function scopedAnalytics(m: LearnerModel, c: EngineContent, s: Scope) {
  const upTo = { to: s.to }
  const period = { from: s.from, to: s.to }
  const submissions = m.attempts.filter((a) => inScope(a, c, s))
  const decidedAt = new Map(activityRecords(m, c, upTo).map((r) => [r.id, r.completedAt]))
  const ids = new Set(submissions.filter((a) => {
    if (a.duplicate || !decidedAt.has(a.activityId)) return false
    const done = decidedAt.get(a.activityId)
    return done === null || Date.parse(a.ts) <= Date.parse(done!)
  }).map((a) => a.activityId))
  const byEvent = new Map(m.attempts.map((a) => [a.eventId, a]))
  const everyObjective = !s.module && !s.objective && !s.difficulty
  const base: LearnerModel = {
    ...m,
    transfers: m.transfers.filter((t) => { const a = byEvent.get(t.attemptId); return !!a && inScope(a, c, s) }),
    quickChecks: everyObjective && (!s.mode || s.mode === 'reinforcement') ? m.quickChecks.filter((q) => inWindow(q.ts, period)) : [],
    diagnosticRuns: s.mode || s.difficulty ? [] : m.diagnosticRuns
      .filter((r) => inWindow(r.completedAt, period) && r.responses.every((x) => inWindow(x.ts, period)))
      .map((r) => ({ ...r, responses: r.responses.filter((x) => fitsObjective(c, x.objective, s)) })),
    misconceptions: m.misconceptions.filter((r) => fitsObjective(c, r.objective, s)),
  }
  const byActivity: LearnerModel = { ...base, attempts: m.attempts.filter((a) => ids.has(a.activityId)) }
  const bySubmission: LearnerModel = { ...base, attempts: submissions }
  const sup = supplementaryIndicators(byActivity, c, upTo)
  const subSup = supplementaryIndicators(bySubmission, c, upTo)
  const ev = evidence(byActivity, c)
  const subEv = evidence(bySubmission, c)
  return {
    submissions,
    activities: ids.size,
    skillCheckAnswers: base.diagnosticRuns.reduce((t, r) => t + r.responses.length, 0),
    quickCheckAnswers: base.quickChecks.length,
    primary: primaryIndicators(byActivity, c, upTo),
    supplementary: { ...sup, tracing: subSup.tracing, misconceptionRecurrence: subSup.misconceptionRecurrence },
    functional: functionalCorrectness(bySubmission, upTo),
    evidence: { ...ev, medianResponseSec: subEv.medianResponseSec, timedSubmissions: subEv.timedSubmissions, duplicates: subEv.duplicates },
  }
}

/** Why an indicator cannot be computed in a scope by definition (not merely for lack of records); null when it can. */
export function notApplicable(s: Scope): Record<'objectiveLevel' | 'hlcr' | 'rta' | 'challenges' | 'conceptual', string | null> {
  return {
    objectiveLevel: s.mode === 'challenge' ? 'Integrated challenges are counted separately: see Skill integration and Knowledge transfer.' : null,
    hlcr: s.mode === 'challenge' ? 'HLCR counts objective-level activities; integrated challenges are counted separately.' : s.difficulty && s.difficulty !== 'hard' ? 'HLCR counts Hard activities only.' : null,
    rta: s.mode && s.mode !== 'reinforcement' ? 'RTA counts only the near-transfer checks given during reinforcement.' : null,
    challenges: s.mode && s.mode !== 'challenge' ? 'Counts integrated challenges only, which have their own learning mode.' : null,
    conceptual: s.difficulty ? 'Skill-check and quick-check items have no difficulty level.' : s.mode && s.mode !== 'reinforcement' ? 'Skill-check items belong to no learning mode; quick checks belong to Reinforcement.' : (s.module || s.objective) && s.mode ? 'Quick-check items record no objective.' : null,
  }
}
