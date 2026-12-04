import type { Activity } from '../dsl'
import { FUNCTIONS_BANK } from './functions'
import { POINTERS_BANK } from './pointers'
import { PARAMS_BANK } from './params'
import { applyConversions } from './conversions'
import { tagActivity } from '../tagging'
import { applyRubric } from '../rubric'
import { applyAlignment } from '../alignment'
import { CHALLENGES } from '../challenges'
import type { SOId } from '../objectives'

export const ACTIVITIES: Activity[] = applyConversions([...FUNCTIONS_BANK, ...POINTERS_BANK, ...PARAMS_BANK])
for (const a of ACTIVITIES) tagActivity(a, a.explicit ?? {})
// Phase 5 sub-skill alignment review (content/alignment.ts): evidence-based tag additions and removals
applyAlignment(ACTIVITIES)
// rubric criteria of the released activities (after tagging: response criteria carry the activity's sub-skills)
applyRubric(ACTIVITIES)
/** Every gradable activity by id: the 345 activities and the 15 integrated challenges (content/challenges.ts). */
export const ACT = Object.fromEntries([...ACTIVITIES, ...CHALLENGES].map((a) => [a.id, a])) as Record<string, Activity>
export const BY_SO = ACTIVITIES.reduce((m, a) => { (m[a.so] ||= []).push(a); return m }, {} as Record<SOId, Activity[]>)
