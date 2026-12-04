// Research model across progress resets (Phase 5, reset decision; proposal Evaluation B "Measurement window").
//
// Operationally a progress reset starts the student's record again: buildModel folds only the events after the last reset,
// and the app shows that state. Research evidence is not discarded by a reset: every eligible event in the measurement
// window counts, before and after it. This module folds each segment between resets with the same engine (so every event
// is interpreted in the state it was produced in), then merges the segments into one model for the indicator functions:
//  - attempts are concatenated in time order, so an activity attempted before and after a reset is one activity with one
//    list of submissions: its first success and its final submission are decided over the whole list (no double counting
//    of the activity, the unit of SCR, CAR, HLCR, ARC and the activity-level supplementary indicators);
//  - hint requests, quick-check responses, transfer assignments and skill-check runs are concatenated (runs renumbered in
//    time order, so "the first completed run in the window" stays the first one);
//  - misconception records of the same objective and signature are merged (evidence in time order);
//  - an activity is abandoned when it was abandoned in some segment and never completed in any;
//  - the operational state (statuses, remediation in progress, path) is the last segment's, as the app shows it.
// Indicators computed on this model are research values; resets are reported with them (validation and the per-student
// `resets` list) so the researchers can interpret them. Not used by the running app.
import type { ProgressEventDTO, Thresholds } from '../services/api/types'
import { buildModel, MISCONCEPTION_RULES } from './fold'
import type { EngineContent, LearnerModel, MisconceptionRules } from './types'

export type ResearchModel = { model: LearnerModel; resets: string[]; segments: number }

export function researchModel(events: ProgressEventDTO[], content: EngineContent, T: Thresholds, MR: MisconceptionRules = MISCONCEPTION_RULES): ResearchModel {
  // the same order as buildModel: time, then input order for ties
  const ordered = events.map((e, i) => ({ e, i })).sort((x, y) => (x.e.ts < y.e.ts ? -1 : x.e.ts > y.e.ts ? 1 : x.i - y.i)).map((x) => x.e)
  const resets = ordered.filter((e) => e.type === 'progress_reset').map((e) => e.ts)
  if (!resets.length) return { model: buildModel(ordered, content, T, MR), resets, segments: 1 }
  const parts: ProgressEventDTO[][] = [[]]
  for (const e of ordered) {
    if (e.type === 'progress_reset') parts.push([])
    else parts[parts.length - 1].push(e)
  }
  const models = parts.filter((p) => p.length).map((p) => buildModel(p, content, T, MR))
  if (!models.length) return { model: buildModel(ordered, content, T, MR), resets, segments: 0 }
  return { model: merge(models), resets, segments: models.length }
}

const byTs = <X extends { ts: string }>(xs: X[]) => xs.map((x, i) => ({ x, i })).sort((a, b) => (a.x.ts < b.x.ts ? -1 : a.x.ts > b.x.ts ? 1 : a.i - b.i)).map((a) => a.x)

function merge(models: LearnerModel[]): LearnerModel {
  const last = models[models.length - 1]
  const attempts = byTs(models.flatMap((m) => m.attempts))
  const completed = new Set(attempts.filter((a) => a.passed && !a.duplicate).map((a) => a.activityId))
  const firstSeen = new Map<string, string>()
  for (const m of models) for (const [id, ts] of m.firstSeen) if (!firstSeen.has(id) || ts < firstSeen.get(id)!) firstSeen.set(id, ts)
  const abandoned = new Set<string>()
  const abandonedAt: Record<string, string> = {}
  for (const m of models) for (const id of m.abandoned) if (!completed.has(id)) { abandoned.add(id); abandonedAt[id] = m.abandonedAt?.[id] ?? abandonedAt[id] }
  const runs = models.flatMap((m) => m.diagnosticRuns).map((r, i) => ({ r, i, at: r.completedAt ?? r.responses[0]?.ts ?? '' }))
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.i - b.i)).map((x, k) => ({ ...x.r, run: k + 1 }))
  const mis = new Map<string, LearnerModel['misconceptions'][number]>()
  for (const m of models) for (const r of m.misconceptions) {
    const key = `${r.objective}|${r.signature}`
    const prev = mis.get(key)
    if (!prev) { mis.set(key, { ...r, evidence: [...r.evidence] }); continue }
    mis.set(key, {
      ...r, // state and sub-skill as last recorded
      occurrences: prev.occurrences + r.occurrences,
      firstAt: prev.firstAt < r.firstAt ? prev.firstAt : r.firstAt,
      lastAt: prev.lastAt > r.lastAt ? prev.lastAt : r.lastAt,
      reinforcedAt: prev.reinforcedAt ?? r.reinforcedAt,
      evidence: byTs([...prev.evidence, ...r.evidence]),
    })
  }
  return {
    ...last,
    attempts,
    hintRequests: byTs(models.flatMap((m) => m.hintRequests)),
    quickChecks: byTs(models.flatMap((m) => m.quickChecks)),
    transfers: byTs(models.flatMap((m) => m.transfers)),
    diagnosticRuns: runs,
    misconceptions: [...mis.values()],
    firstSeen,
    abandoned,
    abandonedAt,
  }
}
