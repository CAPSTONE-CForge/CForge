// Public surface of the adaptive engine (pure, framework-free).
export * from './types'
export { buildModel, MISCONCEPTION_RULES, STATUS_LABEL, STATUS_RANK, ACTIVE_STAGES } from './fold'
export { researchModel, type ResearchModel } from './research'
export { indexContent, dependentsOf, activitiesFor, practicePool } from './content'
export * from './queries'
export * from './aggregate'
export { resolveSubmission, resolveItem, diagnosticRun, serverProvenance, clientProvenance, type Refusal } from './serverRules'
export { versionStamp, ENGINE_VERSION, MODEL_VERSION, THRESHOLDS_VERSION, RELEASE_ID, type VersionStamp } from './versions'
