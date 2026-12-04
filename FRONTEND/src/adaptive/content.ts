// Builds the engine's content index from the public catalogue (no reference solutions needed).
import type { CatalogDTO, ObjectiveId, SubSkillId } from '../services/api/types'
// (practicePool and activitiesFor below are shared by the fold and the queries so both use one pool)
import type { EngineActivity, EngineContent, EngineObjective } from './types'

export function indexContent(c: Pick<CatalogDTO, 'sequence' | 'objectives' | 'subSkills' | 'activities' | 'items' | 'challenges' | 'challengeCategories' | 'dependencyModel'>): EngineContent {
  // an older catalogue without the G/S split: every prerequisite is treated as genuine
  const objectives = Object.fromEntries(c.objectives.map((o) => [o.id, { id: o.id, module: o.module, kind: o.kind, title: o.title, prereqs: o.prereqs, genuine: o.genuine ?? o.prereqs, gates: o.gates ?? [] }])) as Record<ObjectiveId, EngineObjective>
  const related = Object.fromEntries(c.objectives.map((o) => [o.id, [...new Set([...(o.related ?? o.prereqs), ...(o.genuine ?? o.prereqs)])]])) as Record<ObjectiveId, ObjectiveId[]>
  const closureOver = (next: (id: ObjectiveId) => ObjectiveId[]) => {
    const walk = (id: ObjectiveId, acc: Set<ObjectiveId>) => {
      for (const p of next(id)) if (!acc.has(p)) { acc.add(p); walk(p, acc) }
      return acc
    }
    return Object.fromEntries(c.sequence.map((id) => [id, walk(id, new Set())])) as Record<ObjectiveId, Set<ObjectiveId>>
  }
  const closure = closureOver((id) => related[id] ?? [])
  const genuineClosure = closureOver((id) => objectives[id]?.genuine ?? [])
  const activities: Record<string, EngineActivity> = {}
  const byObjective = Object.fromEntries(c.sequence.map((id) => [id, [] as EngineActivity[]])) as Record<ObjectiveId, EngineActivity[]>
  const activitySkills: Record<string, Set<SubSkillId>> = {}
  for (const a of c.activities) {
    const ea: EngineActivity = { id: a.id, objective: a.objective, difficulty: a.difficulty, kind: a.kind, title: a.title, skillsUsed: a.skillsUsed, testSkills: a.testSkills, checkSkills: a.checkSkills, ...(a.reserved ? { reserved: true } : {}) }
    activities[a.id] = ea
    byObjective[a.objective]?.push(ea)
    activitySkills[a.id] = new Set([...a.skillsUsed, ...a.testSkills.flat(), ...a.checkSkills.flat()])
  }
  // integrated challenges: reachable by id (access, grading, history), but outside byObjective, the totals and the pools
  const challenges = (c.challenges ?? []).map((a): EngineActivity => ({ id: a.id, objective: a.objective, difficulty: a.difficulty, kind: a.kind, title: a.title, skillsUsed: a.skillsUsed, testSkills: a.testSkills, checkSkills: a.checkSkills, challenge: a.challenge }))
  for (const a of challenges) activities[a.id] = a
  return {
    sequence: c.sequence,
    objectives,
    subSkills: Object.fromEntries(c.subSkills.map((s) => [s.id, { id: s.id, objective: s.objective, label: s.label, foundation: s.foundation, demo: s.demo }])),
    activities,
    items: Object.fromEntries(c.items.map((i) => [i.id, { id: i.id, purpose: i.purpose, objective: i.objective, subSkills: i.subSkills, type: i.type }])),
    byObjective,
    closure,
    genuineClosure,
    gatesByDiagnosticFastTrack: !!c.dependencyModel?.gatesByDiagnosticFastTrack,
    activitySkills,
    totalActivities: c.activities.length,
    challenges,
    challengeCategories: c.challengeCategories ?? [],
  }
}

/** Objectives that (directly or indirectly) build on `id` (candidate scope). */
export function dependentsOf(content: EngineContent, id: ObjectiveId): ObjectiveId[] {
  return content.sequence.filter((o) => content.closure[o]?.has(id))
}

/** Reinforcement pool for a remediation: the sub-skill on its own (`own`) and applied in the original
 *  objective's context (`contextual`: activities of that objective exercising the sub-skill or a sub-skill
 *  founded on it, e.g. 2.2 “passes &var” for 3.1 “gets an address with &”). */
export function practicePool(content: EngineContent, subSkill: SubSkillId, originObjective: ObjectiveId, exclude?: string) {
  const own = activitiesFor(content, subSkill).filter((a) => a.id !== exclude)
  // reserved verification activities are never reinforcement material (FR-IV-02, D4)
  const applies = (id: string) => [...(content.activitySkills[id] ?? [])].some((x) => x === subSkill || content.subSkills[x]?.foundation === subSkill)
  // a challenge's objective is an anchor for display only: reinforce the objective the quick check confirmed (Part E, step 6)
  if (exclude && content.activities[exclude]?.challenge) {
    const weak = content.subSkills[subSkill]?.objective
    const mine = own.filter((a) => a.objective === weak)
    return { own: mine.length ? mine : own, contextual: [] }
  }
  const contextual = (content.byObjective[originObjective] ?? []).filter((a) => a.id !== exclude && !a.reserved && applies(a.id))
  return { own, contextual }
}

/** Activities that exercise a sub-skill: released practice activities tagged with it (activity, test or mandatory
 *  criterion tags). No activity is added only to fill the pool (Phase 5: the former top-up with untagged activities of the
 *  sub-skill's objective was removed); a small pool is a content gap, and an exhausted pool is recorded when a check falls
 *  due (fold.ts, `transfers`). The adaptive engine counts reinforcement successes on exactly this pool. */
export function activitiesFor(content: EngineContent, subSkill: SubSkillId): EngineActivity[] {
  return Object.values(content.activities).filter((a) => !a.reserved && !a.challenge && content.activitySkills[a.id]?.has(subSkill))
}

/** CAR criteria of one evaluated submission (proposal, Evaluation B and the evidence list: "concept-specific coding criteria
 *  (mandatory and supplementary rubric criteria ...) used for CAR"; test-case results decide success or failure and are not
 *  rubric criteria). Applicable and satisfied are the criteria recorded with the submission when it was evaluated: a
 *  submission evaluated before its activity had criteria recorded none, and none are inferred for it afterwards (no rubric
 *  result is fabricated for historical evidence). A submission without applicable criteria is left out of CAR (never 0). */
export function rubricCriteria(a: { checksPassed: number; checksTotal: number }) {
  const applicable = Math.max(0, a.checksTotal)
  return { satisfied: Math.min(Math.max(0, a.checksPassed), applicable), applicable }
}
