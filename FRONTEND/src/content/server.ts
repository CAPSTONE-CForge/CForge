// Internal content WITH answers (reference solutions, hidden tests, item answers) plus the graders.
// Never imported by the app: the backend grades (the content is exported for it: scripts/export-content.ts),
// and the tests' in-memory server (tests/support) uses it to stand in for the backend.
import { ACT as BANK, ACTIVITIES as BANK_ACTIVITIES } from './bank'
import { inReleaseOrder, isReleased } from './release'
import type { Activity } from './dsl'
/** Only the published release (FR-ACT-06): every server path (serve, grade, hint, access) refuses the rest as unknown. */
export const ACTIVITIES: Activity[] = inReleaseOrder(BANK_ACTIVITIES.filter(isReleased))
export const ACT: Record<string, Activity> = Object.fromEntries(Object.entries(BANK).filter(([, a]) => isReleased(a)))
/** The whole authored bank, released or not: for content checks such as "a formal form reuses no bank activity". */
export { BANK_ACTIVITIES }
export { ITEM, ITEMS } from './items'
export { activityHints, buildCatalog, toActivityDTO } from './catalog'
export { grade, referenceRun } from '../engine/grading/evaluate'
export { gradeItem } from '../engine/grading/items'
export { OBJ } from './objectives'
export { SUBSKILL } from './subskills'
export { PATTERN } from './misconceptions'
