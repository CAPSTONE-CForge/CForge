// Internal content WITH answers (reference solutions, hidden tests, item answers) plus the graders.
// In mock mode this module is loaded lazily, as its own chunk, by the mock services only. In API mode it
// is never imported by the app (the content can be exported for the backend: scripts/export-content.ts).
export { ACT, ACTIVITIES } from './bank'
export { ITEM, ITEMS } from './items'
export { activityHints, buildCatalog, toActivityDTO } from './catalog'
export { grade, referenceRun } from '../engine/grading/evaluate'
export { gradeItem } from '../engine/grading/items'
export { OBJ } from './objectives'
export { SUBSKILL } from './subskills'
export { PATTERN } from './misconceptions'
