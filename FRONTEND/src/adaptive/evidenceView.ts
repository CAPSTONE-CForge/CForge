// Adaptive evidence, for reading at a glance: the result word of each change, the summary line, the changes grouped by
// objective, and one short line per change type. Read-only: it only reads what adaptiveChanges() and the saved
// decisions already hold; no count, minimum or calculation from evidence.ts changes here.
import type { Decision, DecisionKind } from './types'
import { STATUS_LABEL } from './fold'
import { CHANGE_LABEL, type Change, type Count } from './evidence'
import type { ObjectiveId } from '../services/api/types'

export type Outcome = 'improved' | 'not_yet' | 'too_early'
export const OUTCOME_LABEL: Record<Outcome, string> = { improved: 'Improved', not_yet: 'Not improved yet', too_early: 'Too early to tell' }

const rate = (c: Count) => c.n / c.d

/** Improved: a higher pass rate after than before. Not improved yet: the same or lower. Too early to tell: a side has too
 *  few submissions. A harder level compares only within the new level (later against its first 3), never with the
 *  easier level before, and stays too early until "Later at this level" has data. */
export function outcome(c: Change): Outcome {
  const [from, to] = c.harder ? [c.harder.after, c.harder.later] : [c.before, c.after]
  if (!from || !to) return 'too_early'
  return rate(to) > rate(from) ? 'improved' : 'not_yet'
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "5 changes on 4 objectives: 1 improved, 3 not yet improved, 1 too early to tell." Parts with nothing are left out. */
export function summary(changes: Change[]): string {
  const by = { improved: 0, not_yet: 0, too_early: 0 }
  for (const c of changes) by[outcome(c)]++
  const parts = [by.improved && `${by.improved} improved`, by.not_yet && `${by.not_yet} not yet improved`, by.too_early && `${by.too_early} too early to tell`].filter(Boolean)
  const objectives = new Set(changes.map((c) => c.objective)).size
  return `${plural(changes.length, 'change', 'changes')} on ${plural(objectives, 'objective', 'objectives')}: ${parts.join(', ')}.`
}

/** The changes grouped by objective, each objective once. Groups are ordered by their newest change; the changes keep
 *  the newest-first order adaptiveChanges() gives them. */
export function groupByObjective(changes: Change[]): { objective: ObjectiveId; changes: Change[] }[] {
  const groups = new Map<ObjectiveId, Change[]>()
  for (const c of changes) groups.set(c.objective, [...(groups.get(c.objective) ?? []), c])
  return [...groups].map(([objective, list]) => ({ objective, changes: list }))
}

export type Part = { kind: DecisionKind; label: string; rule: string | null; reasons: string[] }

/** Each change type of one change with its own saved reasons and rule, from the decisions of that moment and objective. */
export function partsOf(c: Change, decisions: Decision[]): Part[] {
  const mine = decisions.filter((d) => d.ts === c.ts && d.objective === c.objective)
  return c.kinds.map((kind) => {
    const reasons = [...new Set(mine.filter((d) => d.kind === kind).map((d) => d.reason))]
    return { kind, label: CHANGE_LABEL[kind] ?? kind, rule: ruleOf(reasons), reasons }
  })
}

// shortcut: a decision saves no rule id, so the rule is read from its reason text ("… (R5).") and a reason without one
// shows only the change type; read Decision's own field instead if it ever records the rule
function ruleOf(reasons: string[]): string | null {
  for (const r of reasons) { const m = /\((R\d+)\)/.exec(r); if (m) return m[1] }
  return null
}

const STATUSES = Object.values(STATUS_LABEL)
const LEVELS: Record<string, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }
const quoted = (reasons: string[]) => reasons.map((r) => /“([^”]+)”/.exec(r)?.[1]).find(Boolean)

/** One plain line for a change type, built from its saved reasons and the levels found for it. */
export function shortLine(p: Part, c: Change): string {
  const skill = quoted(p.reasons)
  switch (p.kind) {
    case 'easier_activities': {
      const level = p.reasons.map((r) => /recommending (\w+) activities/.exec(r)?.[1]).find(Boolean)
      return level && LEVELS[level] ? `The next activities are ${LEVELS[level]}, with more guidance.` : 'The next activities are easier, with more guidance.'
    }
    case 'increase_difficulty': {
      const to = c.harder?.to ?? p.reasons.map((r) => /difficulty to (\w+)/.exec(r)?.[1]).find(Boolean)
      return to && LEVELS[to] ? `The next activities moved up to ${LEVELS[to]}.` : 'The next activities moved up a level.'
    }
    case 'revisit_prerequisite': return skill ? `A related skill is reinforced: “${skill}”.` : 'A related skill is reinforced.'
    case 'explain_concept': return skill ? `An extra explanation of “${skill}” was shown.` : 'An extra explanation was shown.'
    case 'interactive_demo': return 'A lab was recommended.'
    case 'status_change': {
      for (const r of p.reasons) {
        const m = / ([^:]+?) → (.+?)(?: \(.*\))?\.$/.exec(r.slice(r.lastIndexOf(':')))
        if (m && STATUSES.includes(m[1]) && STATUSES.includes(m[2])) return `Now ${m[2]}, was ${m[1]}.`
      }
      return 'The status changed.'
    }
    default: return p.label
  }
}

/** The change from the first 10 to the last 10: a count difference when both totals match, else percentage points. */
export function delta(a: Count, b: Count): string {
  const sign = (x: number) => (x > 0 ? `+${x}` : x < 0 ? `−${-x}` : '')
  if (a.d === b.d) return b.n === a.n ? 'No change' : sign(b.n - a.n)
  if (!a.d || !b.d) return 'No change'
  const pts = Math.round(rate(b) * 100) - Math.round(rate(a) * 100)
  return pts ? `${sign(pts)} points` : 'No change'
}
