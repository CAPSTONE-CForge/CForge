# Phase 2 report: adaptive correctness

Branch `VERONA_BRANCH`, uncommitted, on top of Phase 1 (also uncommitted) and `82225e3`. Report date: 3 December 2026.
**CForge is not research-ready.** Phase 2 is implemented and passes its automated tests. Nothing in it has been
researcher-validated. No database was created, changed or migrated.

Status words: **implemented** = code written; **technically validated** = passes automated tests on this machine;
**researcher-validated** = accepted by the researchers or instructors (nothing yet).

## 1. Corrections

| # | Requirement IDs | Before | After | Status |
|---|---|---|---|---|
| 1 | FR-PDM-01, -02, -05, R9 | One `prereqs` list per objective, not the Appendix B model (e.g. 1.4 needed only 1.2; 3.1 needed 1.4 and 1.5) | Appendix B encoded exactly: `genuine` (G) and `gates` (S); an objective opens when every G is at Applying Independently or better and every enabled gate is satisfied | technically validated |
| 2 | FR-PDM-04 | No gates | Gates configurable per release (`GATES.disabled`); a gate can be satisfied by the skill-check fast-track flag when `satisfiedByDiagnosticFastTrack` is on (off by default, proposal: modules unlock "through fast-track verification rather than through diagnostic results alone") | technically validated |
| 3 | FR-PDM-09 | Model version `pdm-legacy-2026.11` | `pdm-appendixB-2026.12-1` on every event and in the catalogue (`dependencyModel`) | technically validated |
| 4 | FR-PDM-07, R7 | Remediation candidates followed the old prerequisite list | Unchanged in behaviour, now explicit: candidates follow the authored `related` scope (the old lists) plus G. Appendix B alone would have dropped the proposal's own example (2.2 `update(&score);` → SO 1.4, "contextual for 2.2") | technically validated; scope needs researcher confirmation (D19) |
| 5 | FR-CPR-03, Table A-2 | Applying Independently never went down; at Applying, two failed first tries gave Needs Reinforcement | Applying → **Developing** after two consecutive independent (unassisted) failures on practice; Applying must be shown again from that point; an open verification offer is withdrawn | technically validated |
| 6 | Table A-2 | Needs Development only before any success | Also after three consecutive unsuccessful Easy activities, until the next success | technically validated |
| 7 | FR-CPR-05, R13 | Needs Reinforcement for regressions at Applying; ended after two independent successes (undocumented count) | Demonstrated → Needs Reinforcement after two consecutive independent failures on activities first seen after verification; ends on one unseen independent success | technically validated |
| 8 | FR-CPR-05, FR-RM-11 | Needs Reinforcement ended when the reinforcement check passed, before the challenge was resumed; any resumption pass confirmed integration | Ends only when the unseen check passed **and** the resumed challenge is solved without help. Guided resumption, cycle limit, release or supersession: stays until an unseen activity of the objective is passed without help | technically validated |
| 9 | FR-ALE-05, R3 | Two independent successes in a row, possibly the same activity | Two independent successes on **distinct** activities | technically validated |
| 10 | FR-ALE-07, R5 | Two failed submissions in a row (same activity counted), no action at Easy | (a) three unsuccessful submissions on one activity without improvement in satisfied criteria, or (b) two consecutive activities at the level not completed; at Easy the laboratory is recommended | technically validated |
| 11 | FR-ALE-08, R6 | Not implemented | An additional explanation decision when the same signature recurs in two submissions within the objective | technically validated |
| 12 | FR-IV-02, D4 | Any unseen Medium or Hard activity could verify | Only the objective's two **reserved** Hard activities (provisionally H4 and H5); never picked for practice, recommendations or reinforcement; the catalogue withholds their title and scenario; the API serves them only while they count (or once seen) and refuses submissions outside verification | technically validated |
| 13 | FR-IV-06 | An offer stayed open forever | When the usable reserved activities can no longer complete it, the offer closes (not passed) and is offered again after renewed independent evidence | technically validated |
| 14 | FR-IV-08 | Not implemented | Fewer than two unseen reserved activities at an offer: verification **deferred**, decision recorded, never waived | technically validated |
| 15 | FR-DIAG-04 | All items presented | Items of an objective whose direct genuine prerequisite was failed in the run are not presented (UI) and refused by the server (`403 DIAGNOSTIC_ITEM_WITHHELD`); the objective stays Not Assessed | technically validated |
| 16 | FR-DIAG-07 | Fast-track flag on all answered items correct | All items correct across at least two item formats | technically validated |

Rule changes bump `ENGINE_VERSION` to `engine-2026.12.3`, `THRESHOLDS_VERSION` to `thresholds-2026.12-provisional-2`
(values unchanged; a regression reinforcement no longer uses `reinforceSuccesses`) and `RELEASE_ID` to
`all-345-reserved-h4h5-provisional`.

## 2. Files

New: `FRONTEND/src/content/verificationPool.ts`, `FRONTEND/tests/phase2.test.ts`, this report.
Changed (frontend): `src/content/{objectives,tagging,catalog}.ts`, `src/services/api/types.ts`,
`src/adaptive/{types,content,fold,queries,serverRules,versions}.ts`, `src/pages/{Diagnostic,Module}.tsx` (text and a
"sequencing gate" label only), `scripts/validate.ts`, `tests/{adaptive,content,verification-rule,phase1,rules-r4-r12-r14,scenarios}.test.ts`,
`tests/support/{memoryServices,scenarios}.ts`, `e2e/{new-student,scenarios,verification}.spec.ts`, `docs/API_CONTRACT.md`,
`docs/research/DATA_DICTIONARY.md`.
Changed (grading service): `src/dispatch.ts` (reserved gate on `/activity`), `tests/dispatch.test.ts`, shared mirror re-synced.
Changed (backend): `LearningService.activity` sends the student's log with the request; `CForgeController` passes the student.

## 3. Test results (this machine, 3 Dec 2026)

| Suite | After Phase 1 | Now |
|---|---|---|
| Frontend unit (Vitest) | 181 | **202 passed** (+16 Phase 2 tests, +2 verification, +3 regression) |
| Frontend e2e (Playwright) | 43 | **43 passed** (3 specs updated, reserved-page check added) |
| Backend (JUnit) | 24 | **24 passed**; DatabaseIntegrityTest skipped (no test DB). **Correction (Phase 3):** this run used classes compiled by the editor's Java extension; three calls in `LearningService` to the old `activity(id)` did not compile with `javac`. Fixed in Phase 3 (PHASE3_REPORT.md, correction 9) |
| Grading service (Vitest) | 15 | **17 passed** (+2 reserved activity gate) |
| Typecheck, lint (0 errors), content validation, bundle check (0 of 450 answer lines), shared-module sync | pass | pass |

19 existing unit tests and 3 e2e specs failed after the change. Each failure was checked against the documents
and was caused by an intended rule change, not a defect; the tests were rewritten to the documented rule (for
example, "two first-try failures flag Needs Reinforcement" became Table A-2's Applying → Developing; "weak 1.4 before
1.3" is impossible under Appendix B because 1.3 is a genuine prerequisite of 1.4, so the fixture now uses weak 1.5
before 1.4). One validator rule (quick check for every cross-module sub-skill) briefly failed when it followed the
dependency model; it now follows the remediation candidate scope, as it did before.
Pre-existing, not changed: the grading service's `npm run typecheck` names a missing `tsconfig.tools.json` (its
`tsc -b` passes).

## 4. Not validated / remaining issues

- **Existing histories are recomputed** under the new rules (the engine is event-sourced). An account that was
  Demonstrated through ordinary Hard activities shows Applying Independently now. No data was changed; every new
  event carries the new versions. Research data must be collected on one release only (see D22).
- **Fast track is impossible for SO 1.5, 3.5 and 2.1**: their skill-check items use one format each (memory, repair,
  memory). Needs a second-format item (content, instructor validation) or acceptance (D21).
- The reserved activities (H4, H5) are a placeholder until instructors select them (D20, Phase 3).
- **FR-DIAG-05** (integrated objectives derived from components) is not implemented: no derivation rule is
  documented (D14).
- **FR-DIAG-07 foundational item**: items have no "foundational" marker, so "a foundational item failed with a
  misconception-indicating response" cannot be applied; all-incorrect still gives Needs Development.
- **FR-RM-15** (accept or postpone restoration) not implemented: it needs a new event type, which needs backend and
  possibly database changes that require your approval.
- R1 ranks only eligible objectives (genuine prerequisites and enabled gates satisfied); objectives whose genuine
  prerequisites are met but a gate is not are shown locked with the gate named.
- Your running backend and grading service must be rebuilt and restarted to use Phase 2 (the backend method signature
  changed). An older grading service still works with this frontend (the catalogue fields are optional).

## 5. Matrix rows changed

Status after Phase 2 (the earlier status of each row is in the 2 December audit).

| Requirement | Now |
|---|---|
| FR-PDM-01, -02, -04, -05, -06, -08, -09 | Implemented, technically validated; the model requires instructor validation |
| FR-PDM-03 | Aligned |
| FR-PDM-07 | Implemented with the authored candidate scope; requires researcher confirmation (D19) |
| FR-CPR-03 | Implemented, technically validated |
| FR-CPR-05, FR-RM-11, FR-RM-13 | Implemented, technically validated (D18 reading) |
| FR-ALE-05 (R3), FR-ALE-07 (R5), FR-ALE-08 (R6) | Implemented, technically validated |
| FR-IV-02, FR-IV-06, FR-IV-08 | Implemented, technically validated; reserved selection pending (D20) |
| FR-DIAG-04 | Implemented, technically validated |
| FR-DIAG-07 | Partially Aligned (two formats done; foundational items not representable) |
| FR-DIAG-05, FR-RM-15 | Not Implemented (D14; FR-RM-15 needs approval) |

## 6. Decisions

Implemented as recommended in the Phase 1 report: D5 (Table A-2 for Applying; R13 for Demonstrated; a confirmed
weakness still sets Needs Reinforcement at any status, as FR-RM-07 says; the R13/FR-RM-07 difference is reported, not
resolved). Still open from Phase 1: D6, D7 (R7 watch window and diagnostic cut-offs remain), D8, D10, D11, D12, D14,
D15, D16, D17.

| ID | Recommended resolution | Basis | Alternatives | Research consequence |
|---|---|---|---|---|
| D4-E (update) | Implemented as deferral: with two reserved activities, any failed verification try (three unsuccessful submissions, a guided pass, or a reserved activity seen before the offer) ends in a recorded deferral | D4; FR-IV-08 | Instructors author more reserved activities within the 207 | Count deferrals from the decision log (`deferred, not waived`) during the pilot |
| D18 (new) | A resumed challenge solved **with guidance** ends the remediation but not Needs Reinforcement; one unseen independent success in the objective ends it | FR-RM-11 ("solved independently"); FR-CPR-05 | Treat a guided resumption as successful | Affects how long objectives stay at Needs Reinforcement |
| D19 (new) | Remediation candidates keep the authored scope (the old lists) plus genuine prerequisites; instructors review it with the signature catalog | Proposal signature example; Appendix B "contextual" links | Genuine prerequisites only (drops 2.2 → 1.4) | RQ4b classification accuracy depends on this scope |
| D20 (new) | Instructors select the two reserved Hard activities per objective in Phase 3 | Proposal "Verification and transfer items" | Keep H4 and H5 | Reserved selection changes `RELEASE_ID` |
| D21 (new) | Add a second-format skill-check item for 1.5, 3.5 and 2.1 | FR-DIAG-03, FR-DIAG-07 | Accept no fast track for them | Without it, strong students cannot fast-track these three |
| D22 (new) | Collect research data only on one fixed release; do not mix histories recorded under different engine, model or threshold versions | FR-ALE-02; event-sourced recomputation | Freeze the engine per account | Mixed versions would change statuses retroactively |
| D23 (new) | Demotion (Applying → Developing) counts practice submissions only; verification tries follow FR-IV-06 | FR-IV-04 allows three submissions per verification activity | Count verification failures too | A failed verification try never demotes by itself |
