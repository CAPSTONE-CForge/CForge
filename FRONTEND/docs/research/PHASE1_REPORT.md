# Phase 1 report: research-critical corrections

Branch `VERONA_BRANCH`, uncommitted on top of `82225e3`. Report date: 3 December 2026.
**CForge is not research-ready.** Phase 1 is implemented and passes its automated tests. Nothing in it has been
researcher-validated, and no database change has been applied anywhere.

Status words used here: **implemented** = code written; **technically validated** = passes automated tests on this
machine; **researcher-validated** = accepted by the researchers or instructors (nothing yet).

## 1. Corrections

| # | Requirement IDs | Before | After | Status |
|---|---|---|---|---|
| 1 | Task 12; FR-ALE-02, FR-RM-01 | The server took the activity context and remediation id from the browser | Derived on the server from the student's own log (`serverRules.resolveSubmission`); the browser's value is kept only as `clientContext` for audit; locked activities refused | technically validated |
| 2 | FR-DIAG-04 (manipulation), Task 12 | A diagnostic item could be answered again to change the result | One answer per item per run; answers after completion refused (409); retake = new run, numbered (`run`) | technically validated |
| 3 | Task 12 | Client-reported values were not marked | Every event carries `provenance` (`reportedBy`, `clientFields`) | technically validated |
| 4 | FR-PDM-09, FR-ACT-10 | No versions on evidence | `versions` = software, engine, content, release, model, thresholds on every event | technically validated |
| 5 | FR-FAM-01 to -15 (D2) | No Formal Assessment Mode | Sessions, tasks, submissions, finish; backend guard on all learning, tutor and AI endpoints; formal UI with Editor, Run, Submit; records apart from the event log; fixtures only | technically validated with fixtures; migration not applied |
| 6 | FR-RST-02/03, D3 | A reset deleted drafts and evaluations | Evaluations kept; drafts copied into the reset record; formal records untouched | technically validated (Java compiles; DB path not run against Postgres) |
| 7 | D3 | No extraction procedure | Read-only extraction SQL and procedure, with the four record categories | written; not run |
| 8 | D13 | No test-database plan | Test-project init, synthetic data, integrity checks, cleanup, env template, integrity test that skips without a test DB | written; not run |
| 9 | Data dictionary | None | `DATA_DICTIONARY.md` | written |
| 10 | Maintenance | Grading service engine copy synced by hand | `scripts/sync-shared.mjs` (`--check` fails on drift) | technically validated |

## 2. Files
New: `FRONTEND/src/adaptive/{serverRules,versions}.ts`, `src/content/version.ts`, `src/content/formal/*`,
`src/pages/Formal.tsx`, `tests/{integrity,formalMode}.test.ts`, `e2e/formal.spec.ts`, `docs/research/*`;
`BACKEND/grading-service/{src/dispatch.ts,scripts/sync-shared.mjs,tests/*,tsconfig.json}`;
`BACKEND/cforge-backend/src/main/java/.../formal/*`, `src/test/java/.../{formal,data}/*`,
`supabase/formal_assessment.sql`, `supabase/test/*`, `supabase/extraction/*`, `.env.test.example`.
Changed: types, interfaces and API client, store, App, Dashboard, memory test server, `check-api-bundle.ts`,
`API_CONTRACT.md`, `LearningService.java`, `CForgeController.java`, grading-service mirror, `.gitignore`.

## 3. Test results (this machine, 3 Dec 2026)

| Suite | Baseline | Now |
|---|---|---|
| Frontend unit (Vitest) | 174 | **181 passed** (+3 integrity, +4 formal mode) |
| Frontend e2e (Playwright) | 42 | **43 passed** (+1 formal flow) |
| Backend (JUnit) | 19 | **24 passed** (+5 formal service); DatabaseIntegrityTest **skipped** (no test DB) |
| Grading service (Vitest) | none | **15 passed** (9 dispatch incl. forged context/remediation, 6 formal) |
| Content validation, bundle check, typecheck, shared-module sync check | — | pass (bundle: 0 of 450 answer lines) |

Problems found during the phase and fixed: (1) `versions.ts` pulled the answer bank into the browser bundle, caught
by `check:bundle`, fixed by moving `CONTENT_VERSION` to `content/version.ts`; (2) the formal view first lacked Run
(FR-FAM-06), added; (3) one existing unit test answered a diagnostic item twice, now done after a retake. A full e2e run
during an edit showed 7 failures from the dev server reloading mid-run; all passed on re-run and on two later full runs.

## 4. Not validated / remaining issues
- No SQL file has run on Postgres (no test project yet). `FormalAssessmentService` database paths are covered by unit
  tests with mocks only; the end-to-end formal flow is covered against the in-memory test server.
- The formal migration is not applied: on the current database the mode reports `provisioned: false` and is off.
- Forms A and B do not exist; scoring is the provisional criteria reading (D10).
- Deleting a student row still cascades to operational records (existing schema). The app never deletes students;
  changing the constraint is a migration that needs approval (D17 below).
- Events recorded before this release have no provenance or versions.
- Formal sessions past their window are closed for submissions, but no automatic `finish_reason='expired'` is written
  (computed at read time).

## 5. Matrix rows changed (from the 2 Dec audit)

| Requirement | Was | Now |
|---|---|---|
| FR-FAM-01/02, 03, 06/07/08/12, 09/10/11, 15 | Not Implemented | Implemented, technically validated; requires runtime validation on the test DB |
| FR-FAM-04/05/13 | Requires Instructor Validation | Loader and validation implemented; forms still require instructor validation |
| FR-FAM-14 | Aligned | Aligned (no consent or participant fields added) |
| Task 12 context and remediation | Not Aligned | Aligned, technically validated |
| FR-DIAG-04 repeated answers | Not Aligned | Partially Aligned (manipulation closed; prerequisite-aware skipping is Phase 2) |
| FR-PDM-09 / FR-ACT-10 version stamps | Not Implemented | Implemented (model and release ids change in Phases 2 and 3) |
| FR-RST-02/03 reset retention | Partially Aligned | Partially Aligned: no permanent deletion; retention policy not decided |
| Extraction / data dictionary | Not Implemented | Written; extraction not yet run |

## 6. Decisions

Decided by you: D1, D2, D3, D4, D9, D13. Recommendations for the others (none implemented):

| ID | Recommended resolution | Basis | Alternatives | Research consequence |
|---|---|---|---|---|
| D5 | Follow Table A-2: two consecutive independent failures move Applying to **Developing**; ask the document authors whether R13's Needs Reinforcement was meant for Demonstrated objectives (not verified) | Appendix A Table A-2 is the transition table | Use R13 for both | Changes how often remediation opens; must be fixed before data collection |
| D6 | The near-transfer activity is an unseen activity of the **same sub-skill in a different objective context**, chosen from the 207 release, with transfer distance recorded on the activity (`transfer: near`) | RTA definition; FR-ACT-01 metadata | Instructor-assigned list per sub-skill | Without it RTA cannot be computed as defined |
| D7 | Remove undocumented thresholds (R7 watch window, extra integration practice, regression reinforcement count, diagnostic cut-offs) or document each as provisional in a release note | SRS 2.4 provisional rules | Keep and document | Undocumented rules threaten construct validity |
| D8 | "Short" Medium narration = the first sentence of each step explanation | Appendix D; FR-VO-07 | Instructor-authored short texts | Affects guided vs independent labelling only if narration counts as help |
| D10 | Confirm SCR-Independent at activity level and CAR = satisfied ÷ applicable (tests + mandatory checks) | Section 1.3 KPIs | Rubric-based criteria per task | Indicators cannot be reported until confirmed |
| D11 | Show the instructor-consultation flag (R12) as a student-facing notice only; no nesting: a new interruption during remediation is queued | FR-RM-12, FR-RM-15 | Allow nesting with a depth limit | Remediation data stay interpretable |
| D12 | Integrated challenges: hints levels 1 to 2, no AI explanations, visualizer allowed but recorded as help | FR-IC-04 pending | Same rules as Hard practice | Determines guided vs independent on challenges |
| D14 | A gate is satisfied when the diagnostic shows the gate objective correct on all its items; integrated objectives are derived from components only when all components are satisfied | FR-PDM-04, FR-DIAG-05 | Majority of items | Changes starting points of the learning path |
| D15 (new) | Keep diagnostic retakes but use **run 1** for research; later runs only for the learner's path | Run numbers now recorded | Allow one retake only | Prevents retake gaming of pre-test-like evidence |
| D16 (new) | Formal Run uses the task's visible sample call; tracing tasks have no Run | FR-FAM-06 | No Run at all | Run on a tracing task would reveal the answer |
| D17 (new) | Change operational foreign keys to `on delete restrict` (additive migration, needs approval) | D3 "do not permanently delete" | Leave; no deletion feature exists | Protects historical records from an accidental delete |
| D4-E (new) | Exhaustion: with 2 reserved Hard per objective, one failed verification try uses the pool; recommend that a second try after remediation is **not** offered from practice items and the objective is flagged for instructor consultation (R12) | D4 constraints (no Phase 2 items, no lower criteria, seen ≠ unseen) | Instructors author extra reserved items inside the 207 count | Some students will end without a second verification; report how many |

Documentation changes to report later: SO 1.2 experiment (D1) under the D7 correction list after Phase 3; interpreter
limits (D9) under the D8 correction after Phase 4.
