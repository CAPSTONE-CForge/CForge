// Version identifiers stamped on every server-recorded event, so research data can be traced to the exact
// software, content, release, dependency model and thresholds that produced it (FR-ACT-10, FR-ALE-02, FR-PDM-09).
// A change to any of these is a new release (SRS 2.4 "Provisional Rules and Thresholds"); bump the identifier with it.
import { CONTENT_VERSION } from '../content/version'

/** The adaptive engine's rule implementation (fold.ts, queries.ts, serverRules.ts). 2026.12.4: Phase 5 indicator definitions.
 *  2026.12.5: CAR from the criteria recorded per submission, the verification CAR condition with missing evidence, pools
 *  without the top-up, transfer eligibility (sub-skill, exhausted pool), research model across resets.
 *  2026.12.6 (Phase 6 diagnostic corrections): no concept diagnosis from a submission that does not compile, the cause
 *  (uninitialized read) named before its consequence, printf format slips and one-byte malloc not diagnosed, using a void
 *  result in the tests diagnosed as 1.4.void-result, opt-in diagnostic criteria (1.4-E5). Scores, CAR and the adaptive
 *  rules are unchanged; only the diagnosis (and what it feeds) differs.
 *  2026.12.7 (Phase 6 completion): when every test fails, a test tag is named only if a failed diagnostic criterion or
 *  the trace agrees (B6-14, the owner's decision replacing limitation L1); the trace comparison names a static local
 *  made ordinary (1.5.lifetime) and a parameter never used (1.2.use-params) (B6-15); printf's +/space flags, zero padding
 *  of negatives, %e, %g and %u print what GCC prints (B6-19; every released reference output is unchanged). Scores, CAR,
 *  thresholds and the adaptive rules are unchanged; only the diagnosis (and what it feeds) differs. */
export const ENGINE_VERSION = 'engine-2026.12.7'
/** The Prerequisite Dependency Model (SRS Appendix B). */
export const MODEL_VERSION = 'pdm-appendixB-2026.12-1'
/** The fixed, provisional thresholds (THRESHOLDS in services/api/types.ts). */
export const THRESHOLDS_VERSION = 'thresholds-2026.12-provisional-2'
/** The published activity release (FR-ACT-06). initial-207-hard-selected-1: Easy/Medium 1–3 and the Hard selection.
 *  initial-207-hard-selected-1-substituted-1: three Easy substitutions of the Phase 5 completion review (SUBSTITUTED in
 *  content/release.ts); same counts, same Hard arrangement. */
export const RELEASE_ID = 'initial-207-hard-selected-1-substituted-1'

export type VersionStamp = { software: string; engine: string; content: string; release: string; model: string; thresholds: string }

/** `software`: the deployed build (set by the server from its environment; 'dev' when unset). */
export function versionStamp(software = 'dev'): VersionStamp {
  return { software, engine: ENGINE_VERSION, content: CONTENT_VERSION, release: RELEASE_ID, model: MODEL_VERSION, thresholds: THRESHOLDS_VERSION }
}
