// Builds the engine's content index from the public catalogue (no reference solutions needed).
import type { CatalogDTO, ObjectiveId, SubSkillId } from '../services/api/types'
// (practicePool and activitiesFor below are shared by the fold and the queries so both use one pool)
import type { EngineActivity, EngineContent, EngineObjective } from './types'

export function indexContent(c: Pick<CatalogDTO, 'sequence' | 'objectives' | 'subSkills' | 'activities' | 'items' | 'challenges' | 'challengeCategories'>): EngineContent {
  const objectives = Object.fromEntries(c.objectives.map((o) => [o.id, { id: o.id, module: o.module, kind: o.kind, title: o.title, prereqs: o.prereqs }])) as Record<ObjectiveId, EngineObjective>
  const closure = {} as Record<ObjectiveId, Set<ObjectiveId>>
  const walk = (id: ObjectiveId, acc: Set<ObjectiveId>) => {
    for (const p of objectives[id]?.prereqs ?? []) if (!acc.has(p)) { acc.add(p); walk(p, acc) }
    return acc
  }
  for (const id of c.sequence) closure[id] = walk(id, new Set())
  const activities: Record<string, EngineActivity> = {}
  const byObjective = Object.fromEntries(c.sequence.map((id) => [id, [] as EngineActivity[]])) as Record<ObjectiveId, EngineActivity[]>
  const activitySkills: Record<string, Set<SubSkillId>> = {}
  for (const a of c.activities) {
    const ea: EngineActivity = { id: a.id, objective: a.objective, difficulty: a.difficulty, kind: a.kind, title: a.title, skillsUsed: a.skillsUsed, testSkills: a.testSkills, checkSkills: a.checkSkills }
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
    items: Object.fromEntries(c.items.map((i) => [i.id, { id: i.id, purpose: i.purpose, objective: i.objective, subSkills: i.subSkills }])),
    byObjective,
    closure,
    activitySkills,
    totalActivities: c.activities.length,
    challenges,
    challengeCategories: c.challengeCategories ?? [],
  }
}

/** Objectives that (directly or indirectly) depend on `id`. */
export function dependentsOf(content: EngineContent, id: ObjectiveId): ObjectiveId[] {
  return content.sequence.filter((o) => content.closure[o]?.has(id))
}

/** Reinforcement pool for a remediation: the sub-skill on its own (`own`) and applied in the original
 *  objective's context (`contextual`: activities of that objective exercising the sub-skill or a sub-skill
 *  founded on it, e.g. 2.2 “passes &var” for 3.1 “gets an address with &”). */
export function practicePool(content: EngineContent, subSkill: SubSkillId, originObjective: ObjectiveId, exclude?: string) {
  const own = activitiesFor(content, subSkill).filter((a) => a.id !== exclude)
  const applies = (id: string) => [...(content.activitySkills[id] ?? [])].some((x) => x === subSkill || content.subSkills[x]?.foundation === subSkill)
  // a challenge's objective is an anchor for display only: reinforce the objective the quick check confirmed (Part E, step 6)
  if (exclude && content.activities[exclude]?.challenge) {
    const weak = content.subSkills[subSkill]?.objective
    const mine = own.filter((a) => a.objective === weak)
    return { own: mine.length ? mine : own, contextual: [] }
  }
  const contextual = (content.byObjective[originObjective] ?? []).filter((a) => a.id !== exclude && applies(a.id))
  return { own, contextual }
}

const MIN_POOL = 4
/** Activities that exercise a sub-skill (tagged). When fewer than four are tagged, the pool is topped up with
 *  Easy/Medium activities of the sub-skill's own objective, so reinforcement can use different activities.
 *  The adaptive engine counts reinforcement successes on exactly this pool. */
export function activitiesFor(content: EngineContent, subSkill: SubSkillId): EngineActivity[] {
  const tagged = Object.values(content.activities).filter((a) => content.activitySkills[a.id]?.has(subSkill))
  if (tagged.length >= MIN_POOL) return tagged
  const obj = content.subSkills[subSkill]?.objective
  const own = obj ? (content.byObjective[obj] ?? []).filter((a) => a.difficulty !== 'hard' && !tagged.includes(a)) : []
  return [...tagged, ...own.slice(0, MIN_POOL - tagged.length)]
}
