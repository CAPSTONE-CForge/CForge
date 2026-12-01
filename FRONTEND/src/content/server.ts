// Internal content WITH answers (reference solutions, hidden tests, item answers) plus the graders.
// Server-only: never imported by the app (npm run check:bundle proves it) (the content can be exported for the backend: scripts/export-content.ts).
export { ACT, ACTIVITIES } from './bank'
export { ITEM, ITEMS } from './items'
export { activityHints, buildCatalog, toActivityDTO } from './catalog'
export { grade, referenceRun } from '../engine/grading/evaluate'
export { gradeItem } from '../engine/grading/items'
export { OBJ } from './objectives'
export { SUBSKILL } from './subskills'
export { PATTERN } from './misconceptions'
