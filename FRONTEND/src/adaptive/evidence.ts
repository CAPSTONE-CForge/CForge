// Adaptive evidence (Learning Analytics): read-only derivations from the learner model's decisions and graded attempts.
// Nothing here changes a status, a decision or a record.
import type { AttemptView, Decision, DecisionKind } from './types'
import type { Difficulty, ObjectiveId } from '../services/api/types'
import { BEFORE_AFTER, EARLY_LATE, MIN_EARLY_LATE, MIN_RATE } from './minimums'

/** The changes CForge makes to what a student does, in the words the page uses. */
export const CHANGE_LABEL: Partial<Record<DecisionKind, string>> = {
  easier_activities: 'Easier activities',
  increase_difficulty: 'Harder activities',
  revisit_prerequisite: 'Reinforcement',
  interactive_demo: 'Lab recommended',
  explain_concept: 'Extra explanation',
  status_change: 'Status change',
  reduce_assistance: 'Less help',
}

export type Count = { n: number; d: number }
/** A harder level (R3): the level before and the new one; `after` is the first 3 submissions at the new level, `later`
 *  the next 3. A lower pass rate right after the step up is expected, so the page does not compare it with before. */
export type Harder = { from: Difficulty | null; to: Difficulty | null; after: Count | null; later: Count | null }
export type Change = { ts: string; objective: ObjectiveId; kinds: DecisionKind[]; reasons: string[]; before: Count | null; after: Count | null; harder?: Harder }
const RANK: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 }

const t = (s: string) => Date.parse(s)
/** A resubmission identical to an earlier one is not new evidence. */
const graded = (attempts: AttemptView[]) => attempts.filter((a) => !a.duplicate)
/** Passed of the list; null when the list is too short to say anything. */
const passed = (l: AttemptView[]): Count | null => (l.length < MIN_RATE ? null : { n: l.filter((a) => a.passed).length, d: l.length })

/** Every change, newest first. Decisions made at the same moment for the same objective are one change. Before: the
 *  submissions on that objective up to and including the one that led to the change; after: the ones that followed. */
export function adaptiveChanges(decisions: Decision[], attempts: AttemptView[]): Change[] {
  const g = graded(attempts)
  const groups = new Map<string, Change>()
  for (const d of decisions) {
    if (!CHANGE_LABEL[d.kind] || !d.objective) continue
    if (d.kind === 'reduce_assistance' && !d.activityId) continue // R4 only: the one logged with a step up (R3) names no activity
    const key = `${d.ts}|${d.objective}`
    let c = groups.get(key)
    if (!c) groups.set(key, (c = { ts: d.ts, objective: d.objective, kinds: [], reasons: [], before: null, after: null }))
    if (!c.kinds.includes(d.kind)) c.kinds.push(d.kind)
    if (!c.reasons.includes(d.reason)) c.reasons.push(d.reason)
  }
  return [...groups.values()].map((c) => {
    const same = g.filter((a) => a.objective === c.objective)
    const before = same.filter((a) => t(a.ts) <= t(c.ts)).slice(-BEFORE_AFTER)
    const later = same.filter((a) => t(a.ts) > t(c.ts))
    const out: Change = { ...c, before: passed(before), after: passed(later.slice(0, BEFORE_AFTER)) }
    if (!c.kinds.includes('increase_difficulty')) return out
    const from = before.at(-1)?.difficulty ?? null
    // shortcut: the decision record saves no difficulty, so the new level is that of the first later submission harder
    // than the last one before; use the decision's own level if Decision ever records one
    const to = from ? later.find((a) => RANK[a.difficulty] > RANK[from])?.difficulty ?? null : null
    const atNew = to ? later.filter((a) => a.difficulty === to) : []
    return { ...out, harder: { from, to, after: passed(atNew.slice(0, BEFORE_AFTER)), later: passed(atNew.slice(BEFORE_AFTER, 2 * BEFORE_AFTER)) } }
  }).sort((a, b) => t(b.ts) - t(a.ts))
}

export type Side = { passed: Count; firstTry: Count; hints: Count }

/** The first and the last 10 graded submissions: passed, first tries passed, and submissions that used a hint. Null
 *  below 20 submissions in total. A first try is the first graded submission on an activity in the whole record. */
export function earlyLate(attempts: AttemptView[]): { early: Side; late: Side; total: number } | null {
  const g = graded(attempts)
  if (g.length < MIN_EARLY_LATE) return null
  const seen = new Set<string>()
  const first = new Set(g.filter((a) => !seen.has(a.activityId) && seen.add(a.activityId)).map((a) => a.eventId))
  const side = (l: AttemptView[]): Side => {
    const f = l.filter((a) => first.has(a.eventId))
    return {
      passed: { n: l.filter((a) => a.passed).length, d: l.length },
      firstTry: { n: f.filter((a) => a.passed).length, d: f.length },
      hints: { n: l.filter((a) => a.assistance.hintMax > 0).length, d: l.length },
    }
  }
  return { early: side(g.slice(0, EARLY_LATE)), late: side(g.slice(-EARLY_LATE)), total: g.length }
}
