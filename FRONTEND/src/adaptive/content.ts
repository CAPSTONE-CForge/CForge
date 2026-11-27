// Builds the engine's content index from the public catalogue (no reference solutions needed).
import type { CatalogDTO, ObjectiveId, SubSkillId } from '../services/api/types'
import type { EngineActivity, EngineContent, EngineObjective } from './types'

export function indexContent(c: Pick<CatalogDTO, 'sequence' | 'objectives' | 'subSkills' | 'activities' | 'items'>): EngineContent {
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
  }
}

/** Objectives that (directly or indirectly) depend on `id`. */
export function dependentsOf(content: EngineContent, id: ObjectiveId): ObjectiveId[] {
  return content.sequence.filter((o) => content.closure[o]?.has(id))
}

/** Activities that exercise a sub-skill. Falls back to the sub-skill's own objective when nothing is tagged. */
export function activitiesFor(content: EngineContent, subSkill: SubSkillId): EngineActivity[] {
  const tagged = Object.values(content.activities).filter((a) => content.activitySkills[a.id]?.has(subSkill))
  if (tagged.length) return tagged
  const obj = content.subSkills[subSkill]?.objective
  return obj ? content.byObjective[obj] ?? [] : []
}
