// Internal interactive items (diagnostic and quick-check). Answers live here and are graded by
// engine/grading/items.ts; the public ItemDTO never contains them.
import type { ItemPurpose, ObjectiveId, SubSkillId } from '../services/api/types'
import { DIAG_ITEMS, type DiagItem } from './diagnostic'
import { DIAG_SKILLS, EXTRA_DIAGNOSTIC, QUICK_CHECKS } from './quickchecks'
import { PATTERN } from './misconceptions'
import { SUBSKILLS_BY_OBJECTIVE } from './subskills'

type Base = { id: string; purpose: ItemPurpose; so: ObjectiveId; subSkills: SubSkillId[]; prompt: string; code?: string; mis?: string }
export type Item = Base &
  (
    | { type: 'build'; tokens: string[]; answer: string[] }
    | { type: 'order'; steps: string[]; answers?: string[][] }
    | { type: 'memory'; cells: { name: string; owner: string; answer: string }[] }
    | { type: 'arrow'; pointer: string; boxes: { name: string; owner: string; value: string }[]; answer: string }
    | { type: 'repair'; line: number; expected: string }
    | { type: 'params'; signature: string; slots: { name: string; type: string; answer: string }[]; args: string[] }
    | { type: 'minitask'; signature: string; starter: string; example?: string; ref: string; tests: string[] }
  )

export function fromDiag(d: DiagItem, purpose: ItemPurpose = 'diagnostic'): Item {
  const subSkills = d.subSkills ?? (d.mis && PATTERN[d.mis] ? [PATTERN[d.mis].subSkill] : [(SUBSKILLS_BY_OBJECTIVE[d.so] ?? [])[0]?.id].filter(Boolean) as SubSkillId[])
  return { ...(d as Item), purpose, subSkills }
}

export const ITEMS: Item[] = [...DIAG_ITEMS, ...EXTRA_DIAGNOSTIC, ...QUICK_CHECKS].map((d) =>
  fromDiag(DIAG_SKILLS[d.id] ? { ...d, subSkills: DIAG_SKILLS[d.id] } : d, d.purpose ?? 'diagnostic'),
)
export const ITEM: Record<string, Item> = Object.fromEntries(ITEMS.map((i) => [i.id, i]))
