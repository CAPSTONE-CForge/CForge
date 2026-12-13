// The content version, in a module of its own so the browser can read it without loading the activity bank
// (catalog.ts imports the reference solutions; scripts/check-api-bundle.ts guards against that reaching the app).
// 2026.12.2 (Phase 5 rubric coverage): rubric criteria on 206 of the 207 released activities (mandatory and supplementary;
// content/rubric.ts) and the sub-skill alignment review (content/alignment.ts). Same 207 activities, so the release id is
// unchanged; submissions evaluated under 2026.12.1 recorded the earlier criteria and are not comparable for CAR.
// 2026.12.3 (Phase 5 completion): 1.4-E2 starts from a void function whose result the tests use; 1.8-E3's seeded defect
// is a block-scoped redeclaration (was a stray semicolon); 3.7-M3 also handles a NULL sentence; criteria for the three
// substituted activities (release initial-207-hard-selected-1-substituted-1) and the corrected tags. Attempts evaluated
// under 2026.12.2 recorded the earlier criteria for these activities: the recomputation flags other content versions.
// 2026.12.4 (Phase 6, PHASE6_BUG_FIXES.md B6-16): 1.5-M1's static-local requirement is tagged 1.5.lifetime (it was
// 1.5.local-scope, taken mechanically from its M_SCOPE pattern), as the same requirement already is in 1.5-H1, 1.5-H3,
// 1.5-H5, 1.8-M3, the SO 1.5 rubric template and the integrated challenges. No activity, criterion, level or test
// changed, so the release id and CAR are unchanged; only the sub-skill a failed 1.5-M1-C1 is evidence of differs.
// 2026.12.5 (basic C only): ternaries rewritten as if/else and casts removed in activity, challenge and laboratory code;
// some test mains changed to match, and 3.4-H1's second test starts from a real address instead of (int *)1. Expected
// outputs, criteria, tags and the release id are unchanged.
// 2026.12.6 (shorter wording): scenarios of at most 20 words and tasks of at most 30; sample outputs no longer repeated in
// the task; a competency and six criterion messages no longer spell out the answer. IC-2a's reference has no helper, so
// the helper is no longer listed as a required signature. Tests, criteria, levels, tags and the release id are unchanged.
export const CONTENT_VERSION = '2026.12.6'
