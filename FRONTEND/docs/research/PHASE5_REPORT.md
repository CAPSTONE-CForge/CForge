# Phase 5 report: research measurement

Branch `VERONA_BRANCH`, uncommitted. Report date: 3 December 2026; §13 added 4 December 2026. Phase 6 was not started.
§12 (completion pass) resolves the issues left open in §1–§11 and supersedes them where they differ; §13 (final
corrections) does the same for §12.

Status words: **implemented** = code written; **technically validated** = passes automated tests on this machine;
**runtime-validated** = exercised against real extraction files or a running system; **researcher-validated** =
accepted by the researchers or instructors. Nothing in this phase is researcher-validated. No result here is a finding
about students, and no claim is made that CForge improves competency.

Definitions, rules and the indicator definition table: [RECOMPUTATION.md](RECOMPUTATION.md). Hand calculation:
`BACKEND/grading-service/tests/fixtures/research/HAND_CALCULATION.md`. Proposed document corrections:
[PHASE5_DOCUMENT_CORRECTIONS.md](PHASE5_DOCUMENT_CORRECTIONS.md).

## 1. D6: RTA (resolved as instructed)

The near-transfer activity is the **check of a reinforcement cycle**: a released practice activity of the reinforced
sub-skill, other than the interrupted activity, given after the quick check and a practice round. It counts only when
the student had never opened or attempted it before the check became due. Verification tasks (ICV), hidden reserved
tasks and integrated challenges (IPC) are outside the pool. The resumed interrupted activity is never counted. When
the engine has to reuse a seen activity because the whole pool was seen, the try is listed and not counted.

RTA = eligible checks completed independently ÷ eligible checks tried × 100, the proposal formula. Checks due but not
tried are `pending`, because the proposal excludes unattempted activities from denominators. With no eligible check
tried, RTA is "Not available".

- **Released bank review.** Of the 207 objective-level activities, 161 are practice and 46 reserved; there are also 15
  challenges. *(Superseded by §12.7–12.8: the top-up was removed; pools are tagged activities only.)* All 48 sub-skills had
  a pool of 4 or more activities, 11 of them topped up with non-Hard activities of their objective. No activity was
  added; the count is unchanged.
- **Status.** Implemented and technically validated: student C (eligible, 100%), student D (seen activity, not
  counted, RTA not available), and 2 frontend tests. Runtime-validated only so far as the real extraction contains no
  reinforcement cycle (RTA not available, as expected). Not researcher-validated.

## 2. D10: SCR and CAR

| | SCR | CAR |
|---|---|---|
| Formula | completed ÷ attempted × 100, per module | Σ satisfied rubric criteria ÷ Σ applicable rubric criteria × 100 on the final submission, per objective |
| Reported | SCR-Independent (primary), SCR-Guided, SCR-All | CAR-Independent (primary), CAR-All |
| Eligible | objective-level activities attempted in the window | the same, with authored rubric criteria |
| Tests (visible and hidden) | decide completion | not counted (decide completion only) |
| Failed / repeated / partial | never completed = attempted, not completed; activity counted once; partial = not completed | final submission in the window; each satisfied criterion counts |
| Missing | nothing attempted → not available | no criteria in scope → not available; `withoutCriteria` reported |

SCR was unchanged; the reading was confirmed and documented. It is kept distinct from the Independent Completion
Rate. CAR changed: in the first pass it counted tests and checks together, and now it counts rubric criteria only,
which the proposal's definition names.

Conflicting passages, reported and not silently resolved (correction list items 3–5; items 3, 4 and FR-ACT-01 are
resolved in §12.2–12.3):
- Proposal "Engine evidence" says criteria are "checked by tests and static code features".
- The name "Code Accuracy Rate" can suggest test correctness.
- FR-ACT-01 requires mandatory and supplementary criteria on every activity, but 150 of 207 activities have none.

## 3. D15: skill-check run

The research run is the first completed run whose answers and completion are all inside the window.
- All runs are kept.
- A better later run is never used, and runs are never combined.
- Synthetic accounts and runs outside the window are excluded.
- If no run qualifies, the value is "not available".
- The skill check is distinct from the formal pre/post assessment, whose records are separate and never read here.

Status: implemented, technically validated (student A: run 1 used; a frontend test covering window selection).

## 4. D31 decisions

The full table is in RECOMPUTATION.md (§D31).
- **D31-a** (assistance after completion stays separate) and **D31-c** (skipped = presented; never-presented not
  counted and not incorrect) were decided in the brief and are implemented.
- **D31-b, d, e and f** were reviewed and retained.
- One change to D31-b: hints asked after completion are now reported apart instead of counted.
- No material issue was found. The stated limits are equal line weights (d), one opportunity per activity (e) and
  dependence on sub-skill tags (f).

## 5. Indicator definitions

Five primary and eleven supplementary indicators. No indicator was added. The per-indicator fields (definition,
purpose, formula, numerator and denominator, source data, eligible and excluded records, period, missing data,
repeated attempts, example, objective) are in RECOMPUTATION.md, "Indicator definitions".

Preserved:
- the ARC fix (failures before the first success only);
- the tracing counts (`predictions`).

## 6. Corrected calculations (this phase, both passes)

| # | Indicator | Before | After | Status |
|---|---|---|---|---|
| 1 | ARC | counted failures after completion | failures before the first success only | technically validated |
| 2 | RTA | counted the resumed interrupted activity | D6 eligible near-transfer checks; not available otherwise | technically validated |
| 3 | CAR | tests + checks (first pass) | rubric criteria only; activities without criteria reported | technically validated |
| 4 | Verification CAR (R8 gate, 70%) | tests + checks | rubric criteria, same function as CAR | technically validated |
| 5 | Supplementary (11) | several did not follow their definitions | as defined | technically validated |
| 6 | Hint dependency | counted hints after completion | up to the first success; after-completion hints reported apart | technically validated |
| 7 | Conceptual understanding | current skill-check run | D15 run; correct, incorrect, skipped, not presented apart | technically validated |
| 8 | Execution tracing accuracy | mean of per-submission fractions | Σ correct ÷ Σ prompts from server-recorded `predictions` | technically and runtime-validated |
| 9 | Abandonment rate | included challenges | objective-level activities | technically validated |
| 10 | Missing data / ÷ 0 | "—" in the app, no research output | "Not available" in both, with the reason | technically validated |

**Effect on adaptation.** Item 4 changes the R8 verification gate wherever an activity has tests but no checks. Those
activities now add nothing to the gate's CAR. If every qualifying activity lacks criteria, the CAR condition no longer
applies, and the other R8 conditions still do: two unseen activities, at least one Hard, and at most three
submissions. `ENGINE_VERSION` is `engine-2026.12.4`; the thresholds did not change. *(Superseded by §12.6: missing
criterion evidence now leaves the gate undecided instead of removing the CAR condition; engine-2026.12.5.)*

## 7. Modified files (Phase 5)

Frontend (the source of the shared modules; the grading-service copies are synced, 43 files):
- `src/adaptive/queries.ts`: `activityRecords`, `transferAssignments`, `primaryIndicators`, `supplementaryIndicators`,
  `researchSkillCheck`, `functionalCorrectness`, `MeasurementWindow`/`inWindow`, `Ratio`, `RTA_NOT_AVAILABLE`.
- `src/adaptive/fold.ts`, `types.ts`: hint requests, quick checks, skill-check runs, transfer records, abandonment
  times (additive model fields); verification CAR.
- `src/adaptive/content.ts`: `rubricCriteria`.
- `src/adaptive/versions.ts`: engine version.
- `src/services/api/types.ts`, `src/services/submissions.ts`: `predictions`, `predictionCounts`.
- `src/pages/Analytics.tsx`: same layout. Adds the RTA row, CAR wording, a "Supplementary indicators" panel, and "Not
  available".
- `tests/indicators.test.ts` (17 tests), `tests/support/memoryServices.ts`, `e2e/evidence.spec.ts`.

Grading service:
- `src/dispatch.ts` (records `predictions`); `tsconfig.json` (includes `scripts/`).
- New: `src/research/recompute.ts`, `scripts/recompute-indicators.ts`, `tests/recompute.test.ts`,
  `tests/fixtures/research/{events.csv, synthetic.csv, HAND_CALCULATION.md}`.

Docs:
- `RECOMPUTATION.md`, this report, `PHASE5_DOCUMENT_CORRECTIONS.md` (new).
- `DATA_DICTIONARY.md` (engine version note), `CONTROLLED_EXTRACTION.md` (step 7), `API_CONTRACT.md` (`predictions`).

No Java file, database, migration, Proposal, SRS, SDD or RRL was changed.

## 8. Recompute script

What the script does:
- Reads only the query 1 and query 7 CSV files and connects to no database.
- Excludes synthetic accounts.
- Takes `--from`/`--to` as the window and `--release` as the expected release.

Outputs:
- `indicators_long.csv`, `missing_data.csv` (missing-data report).
- `activities.csv` (per activity), `transfers.csv`, `skill_checks.csv`.
- `indicators.json` (per student), `validation.json` (data quality).
- `RECOMPUTATION_LOG.txt`, with input checksums.

Second pass:
- added the transfer, skill-check and missing-data reports and the criteria and test columns;
- exit code 2 now also covers missing or other-release version stamps, attempts without server provenance and
  unknown activities, listed on line 2 of the log.

Reruns give byte-identical output files.

## 9. Validation

### Hand-calculated dataset

5 students plus 1 synthetic account, 89 rows. Every expected value was calculated by hand before the tests were run,
and every value matched on the first run. No expected value was changed.

The cases covered:
- first-attempt success; two failures before success; a failure after success;
- incomplete and abandoned, independent, guided, and assistance after completion;
- correct and incorrect predictions;
- a skipped item and a repeated skill check (run 1 used);
- an eligible transfer (C) and a seen activity given as the check (D);
- missing records (B) and zero performance (E);
- synthetic exclusion and window exclusion;
- missing and old-release version stamps.

### Automated tests (this machine, 3 Dec 2026)

| Suite | Before Phase 5 | Now |
|---|---|---|
| Frontend unit (Vitest) | 245 | **256 passed** |
| Frontend e2e (Playwright) | 49 | **49 passed** |
| Grading service (Vitest) | 21 | **34 passed** (13 recomputation tests) |
| Backend (JUnit, rerun although no Java file changed) | 52 passed, 1 skipped | **52 passed, 1 skipped, 0 failed** |
| Typecheck (frontend, grading service), content validation (0 problems), bundle check (no answer lines), shared-module sync (43 files) | pass | pass |
| Lint (oxlint) | | exit 0, 0 errors, 25 warnings, none in a file changed by Phase 5 |

### Runtime validation (isolated environment)

Setup: an isolated PostgreSQL 17.12 with the test marker, on the session scratchpad, plus the backend and grading
service. Secrets were fresh, the AI was off, and email went to a local sink. A new synthetic account
(`@cforge-synthetic.test`) was used, and its verification flag was set in the isolated database only.

| Check | Result |
|---|---|
| Three trace attempts on 1.1-E1 (two wrong, one right) | 201 each; `predictions` {0/2}, {0/2}, {2/2} in the response event |
| Same values in `GET /progress/events` | yes, all three |
| Same values stored in `app.progress_events` | yes; `reportedBy = server`, engine `engine-2026.12.4` |
| Memory attempt on a locked activity (1.5-E1) | 403 `ACTIVITY_LOCKED`, no event (memory counts covered by unit and e2e tests) |
| Recomputation of the isolated export, synthetic list applied | 0 students, 2 synthetic accounts excluded (5 events), exit 0 |
| Same export, empty synthetic list | tracing 2 ÷ 6 = 33.33% as sent. The third attempt is guided: the answer is revealed after two wrong predictions, as the assistance rule says |

Nothing was written to the designated database.

### Real export (technical validation, not findings)

Input: the Phase 4 post-migration extraction of the designated database (access-restricted folder outside the
repository). Output went to new folders there (`phase5b-recompute/`). Aggregates only:

- The format was read: 182 rows, 0 unreadable, 0 duplicates.
- The synthetic account was excluded: 1 account, 50 events.
- 1 student remains.
- **Version flags:** all 132 events predate version stamps, and 11 attempts lack server provenance. Both are flagged,
  and the exit code is 2.
- **Window filtering:** a window ending on 2 Dec leaves out the 1 later event. A window starting on 2 Dec has no
  evidence in it, and all 33 values are "not available".
- **Missing data:** 23 of 43 values are "not available" without a window. Each one is listed with its reason.
- **Reproducibility:** three runs gave byte-identical files (the log's timestamp aside).
- **No identifiable data:** the output holds UUIDs only, with no email, name or password.

### Data protection

| Requirement | Evidence |
|---|---|
| Formal records separate, not used for adaptation, kept through resets | own tables, append-only (trigger refused an update on the isolated DB); not in query 1; Phase 4 runtime: learner model unchanged by a formal session |
| Synthetic accounts distinguishable | reserved domain; query 7; excluded by the recomputation (fixture and isolated runs) |
| Gemini versus rule-based hints | `source` / `provider_called` in the AI interaction records (query 6); both count as assistance |
| Lab and visualizer use not competency evidence | `lab_run` only clears playground state; the visualizer only sets the assistance flag on predict activities |
| Out-of-window records excluded; incompatible versions flagged | window rules; `eventsAfterWindow`, version checks, exit code 2 |
| Exports outside git | the secure folder is outside the repository; the script refuses to overwrite; the fixture is synthetic |
| Consent, mapping, pseudonymization, questionnaires, statistics | outside CForge; nothing added |

## 10. Limitations and blockers

*(Second-pass state; the current limitations are in §12.22.)*

- **Content gaps.** 150 of 207 activities have no rubric criteria, there are no supplementary criteria, and
  objective-level activities record no transfer distance (FR-ACT-01). CAR covers a minority of activities, and
  knowledge transfer uses the challenges only.
- **RTA scope.** RTA depends on reinforcement cycles occurring, and is not available for students who never need one.
  In 11 sub-skills, "same skill" rests on the objective, not a tag.
- **Pre-Phase 5 data.** Attempts recorded before Phase 5 have no `predictions`, and pre-Phase 1 events have no
  versions. They are flagged, and a researcher decision is needed.
- **Reset rule.** The recomputation folds only events after a student's last reset. Whether historical events should
  enter the research indicators is a research decision (D3).
- **Untested at runtime.** The memory-prediction path was not runtime-tested, because the activity is locked for a new
  student. No reinforcement cycle has occurred on a running system.
- **Not validated.** Benchmarks and thresholds remain provisional. Nothing is researcher-validated, and the window
  dates are the study's.
- **Database.** `formal_assessment.sql` is still not applied to the designated database. No migration is needed for
  Phase 5.

## 11. Readiness for Phase 6

*(Second-pass state; see §12.23.)*

Phase 5 is technically complete under the decisions given:
- Every indicator is implemented as defined, with "Not available" handling.
- The recomputation is tested against hand calculation, rerun on the real extraction, and reproducible.
- The `predictions` path is runtime-validated.

Phase 6 can start once the researchers have reviewed the D10 conflicts (correction list items 3–5) and the content
gaps. Those can also proceed alongside Phase 6. Phase 6 has not been started.

## 12. Completion pass: remaining Phase 5 issues (3 Dec 2026)

This section resolves the issues left open above and supersedes §1 (pool top-up), §2 (CAR conflicts), the effect
paragraph of §6, §10 and §11 where they differ. Phase 6 was not started; nothing was committed or pushed; the designated
database was not touched. Status words as at the top of this report: nothing here is researcher- or
instructor-validated.

### 12.1 Original issues

1. 150 of 207 released activities had no rubric criteria, and no activity had supplementary criteria.
2. CAR was ambiguous between test correctness and rubric accuracy.
3. The 70% verification gate treated an activity without criteria as "no CAR condition", so missing evidence could
   bypass the gate.
4. 11 of 48 sub-skill pools were topped up with untagged activities of the objective.
5. RTA did not record why a cycle had no eligible transfer activity (exhausted pool), and some exclusions had no reason.
6. A reset removed pre-reset evidence from the research values.
7. No benchmark review, no runtime validation of memory predictions, of CAR on the ICV, or of RTA.
8. The content validator did not check criteria, pools or transfer eligibility.

### 12.2 Resolved CAR definition

CAR = Σ satisfied applicable rubric criteria ÷ Σ applicable rubric criteria × 100, on the final eligible submission of
each attempted objective-level activity, per objective; primary value over independent activities (Table 22).
- **Rubric criteria** are each activity's `checks`, at two levels:
  - **mandatory**: decides completion together with the tests;
  - **supplementary**: counted in CAR only.
- **How a criterion is decided.** Each criterion is decided by deterministic evidence:
  - a structural rule on the parsed program (39 rule kinds; names are free, so alternative implementations pass);
  - one element of a prediction or construction response (trace, memory, build);
  - the interpreter's leak check;
  - or, for 7 criteria, a source pattern on names the activity itself gives.
- **Tests are not criteria.** Passing every test never yields full CAR by itself.
  - Test correctness is functional correctness (Learning Analytics only).
  - Completion is tests + mandatory criteria.
  - Rubric accuracy is CAR.
  - Independent verification is R8.
  - Mastery is the competency status.
  These are reported apart.
- **Recorded evidence only.** CAR reads the criteria recorded with each submission. Historical submissions keep what
  they recorded, and no rubric result is fabricated for them.
- **Missing evidence.** An activity whose final submission recorded none is left out and reported, never counted as 0%
  or 100%.
- **Conflicts with the Proposal and SRS** are reported in PHASE5_DOCUMENT_CORRECTIONS.md:
  - items 3–4: "checked by tests", resolved toward criterion-based;
  - item 18: the CAR row's "Applicable SOs" reads "Technical subtopics; SO 3.5, 3.6". *Corrected in §13.5*: this
    pass described it as "SO 3.5, 3.6" only and left the scope open. The research scope is the 17 technical subtopics
    plus SO 3.6, and the research output now follows it.

### 12.3 Rubric coverage before and after

| | Before | After (content 2026.12.2) |
|---|---|---|
| Released activities with criteria | 57 of 207 | **206 of 207** (practice 160/161, ICV 46/46) |
| Criteria | mandatory only | 523: 311 mandatory, 212 supplementary |
| By mechanism | patterns and checks | structural 447, response 61, runtime 8, pattern 7 |
| Per module | | Functions 72/72, Pointers 62/63, Parameter Passing 72/72 |

- Only-supplementary activities, with the reason documented in rubric.ts:
  - 1.5-H3: static and global are both valid;
  - 1.8-M2: the defect is decided by the tests.
- Template rules that the reference solution does not use were dropped, and each drop is recorded.
- Name-dependent patterns were replaced by structural rules: `buffer-fits`, `pass-value`, `uses-result`.

### 12.4 Full coverage report

[RUBRIC_COVERAGE.md](RUBRIC_COVERAGE.md), generated by `npm run validate:content -- --report docs/research`. It has
one row per released activity, with the columns requested in the brief.

### 12.5 Activities without criteria

**3.7-E1** has none. Its task is index arithmetic on a string, which the tests fully decide; no structural, response or
runtime criterion can be stated that is not a restatement of a test or a required style. This is a content gap: the
activity would need rewording to carry a criterion. The reason is recorded in `WITHOUT_CRITERIA` (`rubric.ts`), and the
validator fails if any other activity lacks criteria.

### 12.6 Corrected gate behaviour (R8, 70%, unchanged threshold)

CAR is pooled over the qualifying verification submissions, from the recorded criteria.

| Situation | Outcome |
|---|---|
| ≥ 70% and the count conditions met | Demonstrated |
| < 70% with the count conditions met (including completion with low accuracy) | not passed, with the reason; offered again after renewed independent evidence (no permanent block) |
| a qualifying submission without criterion evidence | **not decided**: neither passed nor failed; the student is told to submit again without help; the offer stays open |
| that evidence supplied by a new independent pass within 3 submissions | decided on the pooled criteria |
| evidence that can no longer be supplied | the activity stops qualifying (not waived) |

Evidence:
- `tests/car-gate.test.ts`: 10 cases covering above, equal, below, low accuracy, mixed rubric sizes, no evidence,
  partial evidence, evidence supplied later, and exhausted submissions. Hand values are in HAND_CALCULATION.md.
- Runtime: ICV 1.2 was not passed at 60%.
- `ENGINE_VERSION` engine-2026.12.5.

### 12.7 Results for the 48 sub-skill pools

All 48 have at least 2 released practice activities, drawn only from tagged activities.

| Pool size | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9–21 |
|---|---|---|---|---|---|---|---|---|
| Sub-skills | 1 | 3 | 5 | 7 | 4 | 10 | 4 | 14 |

- **No pool holds:**
  - a reserved (ICV) task;
  - an integrated challenge;
  - a tag the objective may not use.
  The validator checks this.
- **Smaller than 4** (content gaps; a second reinforcement cycle may exhaust them): 1.1.declaration-parts (3),
  1.4.void-result (2), 3.5.null-guard (3), 2.4.string-terminator (3).
- The per-pool table is in [SUBSKILL_ALIGNMENT.md](SUBSKILL_ALIGNMENT.md).
- **Unresolved alignment issue.** The defects of 1.8-E2 (early return), 1.8-E3 (semicolon after `if`) and 1.8-H1
  (useless expression; an ICV task, so in no pool) are not described by any of the 48 sub-skills.
  - Their only allowed tag is 1.5.local-scope, and removing it would leave them untagged.
  - Their criteria are untagged where no sub-skill fits.
  - This is a taxonomy gap for the researchers, and it was not hidden.

### 12.8 The 11 broadly assigned pools

The top-up was removed. The list below was reconstructed from the pre-pass content: the same source with this pass's
rubric and alignment steps switched off reproduces exactly 11 topped-up pools. For each, the earlier pool (tagged + fill)
is followed by the pool now in use.

| Sub-skill | Before (tagged + fill) | Now | How |
|---|---|---|---|
| 1.1.signature-match | 1 + 3 | 4 | 1.7-E2, 1.7-M1, 1.7-M3: student-declared functions called as declared (alignment) |
| 1.1.declaration-parts | 1 + 3 | 3 | 1.1-E3 (prototype-parts responses), 1.1-H2 (declare and define); gap |
| 1.2.numeric-types | 3 + 1 | 4 | 2.7-M1 (integer sum converted before division) |
| 1.2.loop-progress | 3 + 1 | 8 | loops that must advance to end: 1.4-H1, 1.7-M2, 3.6-M2, 3.7-M3, 2.7-M3 |
| 1.4.all-paths-return | 2 + 2 | 7 | criteria and alignment: 1.4-H1, 1.7-M1, 1.7-M3, 3.7-H3, 2.1-M2 |
| 1.4.void-result | 1 + 3 | 2 | 1.7-M1 (void report function); gap |
| 1.6.uses-recursion | 3 + 1 | 5 | 1.6-E3, 1.6-M3: mandatory `recursive` criteria |
| 3.1.value-vs-address | 2 + 2 | 4 | 3.1-M2, 2.8-E1 (value passed where the address is not needed) |
| 3.5.null-guard | 3 + 1 | 3 | none found that genuinely guards NULL; gap |
| 3.5.no-dangling | 3 + 1 | 4 | 3.7-M1 (returns heap memory, not a local) |
| 2.4.string-terminator | 3 + 1 | 3 | none further; gap |

### 12.9 RTA and pool exhaustion

The definition and eligibility rules are unchanged (D6). In `transfers.csv`, every check given is listed with:
- `exercises_sub_skill`;
- `unseen_at_assignment`;
- a reason when it is not counted.

The reasons, in order of precedence:
1. the resumed activity;
2. not a released practice activity (ICV or IPC);
3. does not exercise the sub-skill;
4. **pool exhausted**;
5. seen before.

How exhaustion is recorded:
- While a check is due and no unseen activity is left, `transferUnavailable` gives the exhausted reason, and
  `rta.exhausted` counts the cycle.
- Without an eligible check tried, RTA is "Not available".
- "Exercises the sub-skill" means tagged with it or with a sub-skill founded on it, which is the reinforcement pool's
  own rule.
- Unattempted checks are `pending`, not counted.

### 12.10 Reset decision

The operational behaviour is unchanged: the app shows only what follows the last reset.

For research:
- `researchModel` folds each segment between resets and merges the segments, so the window's evidence on both sides
  counts.
- Each activity counts once: its first success is the earliest one, and CAR reads its final submission in the window.
- Skill-check runs are renumbered in time order.
- Resets are flagged in `resets.csv`, in `validation.json`, and in the RTA notes.
- No record is deleted.

### 12.11 Effect of resets on the 16 indicators

The table is in HAND_CALCULATION.md ("Resets and the 16 indicators"). Worked case, student G:

| Indicator | Research | Operational |
|---|---|---|
| SCR | 4/4 | 2/3 |
| HLCR | 1/1 | 0/1 |
| CAR-All | 9/10 | 5/6 |
| ARC | 0.5 | 0.5 |
| Skill check | the run before the reset, 50% | the run after it, 100% |

### 12.12 Benchmark review

Values are from Proposal Table 23 and Evaluation D, as implemented. None was changed, and none is derived from
literature: the Proposal itself says "Benchmarks are not derived from the reviewed literature (RG10)".

| Item | Proposal value | Implemented | Where | Status |
|---|---|---|---|---|
| SCR | ≥ 80% per module (independent) | 80 | `BENCHMARKS.scr` (`queries.ts`), Analytics | provisional; instructor validation pending |
| CAR | ≥ 70% per objective | 70 | `BENCHMARKS.car` | provisional; depends on rubric validation (Table 23) |
| HLCR | ≥ 70% | 70 | `BENCHMARKS.hlcr` | provisional; "Hard" calibration pending |
| ARC | ≤ 2 | 2 | `BENCHMARKS.arc` | provisional; read with abandonment |
| RTA | ≥ 70% | 70 | `BENCHMARKS.rta` | provisional; scenario equivalence not validated |
| Verification CAR | ≥ 70% | 70 | `THRESHOLDS.verificationCar` | provisional (Evaluation D) |
| Verification activities / submissions | 2 unseen (≥ 1 Hard) / ≤ 3 each | 2 / 3 | `THRESHOLDS` | provisional |
| Applying Independently | provisional (Table 17) | 2 independent Medium/Hard successes | `THRESHOLDS.indepForApplying` | provisional |

Benchmarks are interpretation aids for indicators, not grades, and are not used by the engine; only the thresholds
drive adaptation.

### 12.13 Memory runtime

Isolated stack, new synthetic account:
- **1.5-E1, memory.** A wrong cell gave predictions {0/1}, then the right cell gave {1/1}.
- **3.1-E1, memory.** {2/2}, with 2/2 response criteria.
- **Consistency.** The same values appeared in the response, in `GET /progress/events` and in `app.progress_events`.

### 12.14 CAR runtime

Criteria were recorded with `level` and `basis` on every submission, stamped content 2026.12.2 and engine-2026.12.5.

| Activity | Module | Result |
|---|---|---|
| Easy 1.1-E2 | Functions | 2/2 |
| Hard Task 1, 1.1-H2 | Functions | one Level 1 hint (rule-based); Level 2 refused; guided pass |
| ICV hint request | Functions | refused |
| ICV 1.1 | Functions | 10/10, Demonstrated |
| ICV 1.2 | Functions | 3/5 = 60%: not passed, all tests and mandatory criteria met |
| ICV 1.3 | Functions | rubrics of 9 + 7 criteria, 16/16, Demonstrated |
| ICV 3.1 | Pointers | 6/6, Demonstrated |
| ICV 2.1 | Parameter Passing | 4/4, Demonstrated |

The recomputation of the isolated export agreed with values counted directly from the driver's own records, on 25
comparisons covering:
- CAR-All and CAR-Independent for 6 objectives;
- SCR for 3 modules;
- HLCR 10/11;
- tracing 4/5.

On tracing, my first expected value was 3/4. It was wrong: it left out a 2.1-E1 trace and the counted-once rule for an
identical resubmission. The server had marked that resubmission `duplicateOf`. The expectation was corrected; the code
was not changed.

### 12.15 RTA runtime

| Case | Result |
|---|---|
| Repeated 2.2-E1 mistake and a confirmed quick check | a cycle on 3.1.address-of starts |
| Unseen check 2.2-E3 solved without help | eligible; RTA 1/1 = 100% |
| Resumed 2.2-E1 | not a transfer |
| All 15 pool activities opened before the check | `transferUnavailable` gives "pool exhausted"; the fallback check is listed and not counted; RTA Not available, `exhausted` 1 |
| Reset account | the app showed only the reset event afterwards; the 4 attempt events stayed in the database; research ARC 1/2 = 0.5 against operational 0/2 |

Totals:
- The runtime driver passed 22 of 22 checks.
- `DatabaseIntegrityTest` against the isolated PostgreSQL 17.12 (test marker) passed 13 of 13 checks.
- With the query 7 list, the recomputation excluded every synthetic account (0 students).

### 12.16 Hand-calculated validation

HAND_CALCULATION.md adds students F and G and the Phase 5 file validation. It also covers:
- the transfer cases (valid C, exhausted D, invalid reasons);
- the 9 verification-CAR cases;
- resets and the 16 indicators;
- other cases: memory predictions, missing data, synthetic exclusion, invalid versions, guided and independent
  attempts.

Every expected value was written before the test ran. No expected value of the earlier students A–E changed, because
CAR reads the criteria recorded in their events.

### 12.17 Automated tests (this machine, 3 Dec 2026)

| Suite | Result |
|---|---|
| Frontend unit (Vitest) | **394 passed**, 32 files. New: `criteria.test.ts` 115, `rubric.test.ts` 11, `car-gate.test.ts` 10, indicators 19 |
| Frontend e2e (Playwright) | **49 passed** |
| Grading service (Vitest) | **44 passed** (`recompute-phase5.test.ts` 10 new) |
| Backend (JUnit) | **52 passed, 1 skipped** (the live-AI test, no key), 0 failed |
| `DatabaseIntegrityTest`, isolated DB | **13 passed** |
| Content validator | **0 problems**. A fault-injection run (duplicates, an unsupported rule, unknown functions, an empty description, a missing criterion, an ICV without criteria, a code criterion on a trace activity, a disallowed pool tag) reported all 23 injected problems |
| Typecheck (both), shared-module sync (47 files), bundle check (no answer lines) | pass |
| Lint (oxlint) | exit 0, 0 errors, 29 warnings; the 2 in files of this pass (`validate.ts`, `dsl.ts`) predate it |

Blocked or skipped: none, apart from the live-AI test, which needs a key and was not run.

### 12.18 Version consistency

| Version | Value | Changed? |
|---|---|---|
| CONTENT_VERSION | 2026.12.1 → **2026.12.2** | yes: criteria and tags |
| ENGINE_VERSION | → **engine-2026.12.5** | yes: CAR evidence, gate, diagnosis on the authored checks, pools |
| RELEASE_ID | `initial-207-hard-selected-1` | no |
| MODEL_VERSION | `pdm-appendixB-2026.12-1` | no |
| THRESHOLDS_VERSION | `thresholds-2026.12-provisional-2` | no; values unchanged |

- **Diagnosis unchanged.** Diagnosis uses only the authored (diagnostic) checks, so the new criteria change no
  adaptive diagnosis.
- **Mixed content versions are flagged.** Attempts of different content versions carry different criteria. The
  recomputation counts them per version and flags mixing (exit code 2), and incompatible grading definitions are never
  combined silently.

### 12.19 Actual export recomputation

Input: the Phase 4 post-migration extraction. Output: new folders `phase5c-recompute/` in the protected storage, outside
the repository. Aggregates only:
- **Data read:** 182 rows, 1 student, 1 synthetic account excluded (50 events).
- **Version flags:** 132 events without version stamps, 11 attempts not server-reported, and 11 attempts without a
  content version. Exit code **2**, as expected for pre-stamp data.
- **CAR, 1.1:** 4/4 from recorded criteria, with 2 of 5 activities without them.
- **CAR, 1.2:** not available, with the reason that none of 4 attempted activities recorded criteria.
- **RTA:** not available.
- **Reproducibility:** two runs gave byte-identical files.
- **No identifiable data:** the output contains no email address.

These are technical checks, not findings.

### 12.20 Modified files (this pass)

**Frontend**
- New:
  - `src/engine/grading/criteria.ts`, `src/content/rubric.ts`, `src/content/alignment.ts`, `src/adaptive/research.ts`;
  - `scripts/variants.ts`;
  - `tests/criteria.test.ts`, `tests/rubric.test.ts`, `tests/car-gate.test.ts`.
- Changed:
  - `src/content/{dsl,catalog,version}.ts`, `src/content/bank/index.ts`;
  - `src/engine/grading/evaluate.ts`;
  - `src/adaptive/{content,fold,queries,types,versions,index}.ts`;
  - `scripts/validate.ts`;
  - `tests/indicators.test.ts`.

**Grading service**
- The synced copies.
- `src/research/recompute.ts`, `scripts/recompute-indicators.ts`.
- New: `tests/recompute-phase5.test.ts`, `tests/fixtures/research/events-phase5.csv`; HAND_CALCULATION.md.

**Docs**
- New: RUBRIC_COVERAGE.md, SUBSKILL_ALIGNMENT.md.
- Updated: this report, RECOMPUTATION.md, PHASE5_DOCUMENT_CORRECTIONS.md, DATA_DICTIONARY.md, CONTROLLED_EXTRACTION.md,
  API_CONTRACT.md, SIMULATED_FEATURES.md.

**Not changed**
- No Java file, migration, database, Proposal, SRS, SDD or RRL.
- No UI layout change, and no new feature.

### 12.21 Documentation corrections

PHASE5_DOCUMENT_CORRECTIONS.md:
- items 3, 4 and 16 were revised;
- items 17–21 are new: verification CAR with missing evidence, the CAR objective conflict, the research reading of
  resets, RTA exhaustion, and the validation status of the rubrics and pools.

### 12.22 Limitations and blockers

- **Not validated by people.** The criteria, the tag decisions and the pools are technically validated only. Instructor
  or researcher review has not taken place, and Table 23 requires it for CAR.
- **Content gaps:**
  - 3.7-E1 has no criterion;
  - four pools are smaller than 4;
  - the SO 1.8 control-flow defects have no sub-skill;
  - objective-level activities record no transfer distance.
- **Historical data.** It was evaluated before criteria were recorded: its CAR is partial or not available, and the
  content versions are mixed (flagged). Whether to use it is a researcher decision.
- **Decisions for the researchers:**
  - the CAR objective scope (correction item 18). *Resolved in §13.5* from the Proposal's own wording;
  - whether the benchmarks and thresholds stand.
- **Module split differs from the brief.** The released bank is 72 / 63 / 72 activities per module (8, 7 and 8
  objectives × 9), not 69 / 69 / 69 as the brief states. *Clarified in §13.8*: 69 / 69 / 69 is the split per difficulty
  (Easy / Medium / Hard), which matches. This was not changed; the total of 207, the 161 practice
  activities and the 46 ICV tasks match.
- **Runtime scope.** The runtime ran on an isolated stack only. It has not run on a Supabase test project, and
  `formal_assessment.sql` is still not applied to the designated database.

### 12.23 Readiness

Technically, the Phase 5 issues of the brief are resolved:
- CAR is criterion-based on 206 of 207 activities;
- the gate cannot be bypassed by missing evidence;
- the pools are evidence-based;
- RTA exhaustion is recorded;
- the reset reading is decided and implemented;
- the content validator is extended;
- every suite passes;
- the runtime was validated on an isolated stack.

Before the indicators are used as research evidence, the researchers should review:
- the rubric criteria and the sub-skill alignment (instructor validation);
- correction items 3, 4 and 17–21;
- the remaining content gaps.

Phase 6 can start when they decide; it has not been started.

## 13. Final Phase 5 corrections (4 Dec 2026)

This section resolves the issues that §12.22 left open and supersedes §12 where they differ. Phase 6 was not started.
Nothing was committed or pushed. The designated database was not touched. The Proposal, SRS, SDD and RRL were read, not
edited. Nothing here is researcher- or instructor-validated.

### 13.1 3.7-E1 (no rubric criterion)

The brief's order was tried in turn.
1. **A meaningful criterion for 3.7-E1 itself:** not possible. Its task is index arithmetic on a string, which the tests
   decide completely. Any criterion would restate a test or require a style (§12.5).
2. **An unpublished activity of the same objective at Easy:** **3.7-E4** "Middle Element Address" (`int *middle(int *a,
   int n)` returns a pointer to `a[n / 2]`) is released in its place. Its criteria:
   - mandatory: `middle` never returns the address of a local variable (3.5.no-dangling);
   - supplementary: `middle` moves through memory with pointer arithmetic (3.2.ptr-arith; `&a[n / 2]` is equally
     correct, so this criterion never blocks completion).
   - Both are meaningful for SO 3.7 (pointer results through memory), and the activity is authored content, not new
     content.
3. **A minimal revision:** not needed.

Versioning and history:
- Release `initial-207-hard-selected-1-substituted-1` (`SUBSTITUTED` in `release.ts`); content `2026.12.3`.
- 3.7-E1 stays authored and unpublished, and its reason is kept as a comment in `rubric.ts`.
- `WITHOUT_CRITERIA` is now empty, and the validator fails if any released activity lacks criteria.

### 13.2 Rubric coverage before and after

| | Before (content 2026.12.2) | After (content 2026.12.3) |
|---|---|---|
| Released activities with criteria | 206 of 207 (practice 160/161, ICV 46/46) | **207 of 207** (practice 161/161, ICV 46/46) |
| Criteria | 523: 311 mandatory, 212 supplementary | **528: 313 mandatory, 215 supplementary** |
| By mechanism | structural 447, response 61, runtime 8, pattern 7 | structural 451, response 61, runtime 8, pattern 8 |
| Per module | Functions 72/72, Pointers 62/63, Parameter Passing 72/72 | 72/72, **63/63**, 72/72 |
| Documented without criteria | 3.7-E1 | none |

New or changed criteria:

| Activity | Criterion (level) | Sub-skill | Why it is meaningful |
|---|---|---|---|
| 3.7-E4 | no local address (M); pointer arithmetic (S) | 3.5.no-dangling; 3.2.ptr-arith | the returned pointer must stay valid; arithmetic is the targeted, non-required construct |
| 1.4-E5 | `showScore` keeps the required `void` signature (M); uses its parameter (S) | 1.4.void-result; 1.2.use-params | the tests call it as a statement, so a value-returning version passes every test; only the signature shows the void decision |
| 1.4-E2 | `doubleIt` has the required (int) return type (M), added to "returns, prints nothing" (M) | 1.4.void-result | the starter is now a void function that prints: the student must turn it into a value-returning one |
| 1.8-E3 | no inner variable hides an outer one (M) | 1.5.local-scope | the defect is now a shadowing declaration (§13.4) |
| 1.8-E2 | no statement after a return (M) | 1.3.call-order | the early return is the defect: the statements after it never run |
| 1.8-H1 | no computed value thrown away (M, untagged); `finalGrade` calls `curve` (now M) | —; 1.3.reuse-helpers | the discarded `score + 5;` is the defect; bypassing `curve` passes the tests |

- Template rules that the reference does not use are still dropped, and each drop is recorded (`RUBRIC_NOTES`).
- The full table is in [RUBRIC_COVERAGE.md](RUBRIC_COVERAGE.md) (regenerated).

### 13.3 The four limited pools

| Sub-skill | Before | After | Change and justification |
|---|---|---|---|
| 1.1.declaration-parts | 1.1-E1, 1.1-E3, 1.1-H2 (3) | + **1.1-M1** (4) | tag: 1.1-M1 is "fix the prototype line" (the missing semicolon); telling a prototype from a definition is exactly this sub-skill |
| 1.4.void-result | 1.4-E1, 1.7-M1 (2) | + **1.4-E2**, **1.4-E5** (4) | 1.4-E2 revised (void starter that prints; the student decides it must return a value; mandatory signature criterion). 1.4-E5 (a void display function) is released in place of 1.4-E3 |
| 3.5.null-guard | 3.5-E1, 3.5-E3, 3.5-H5 (3) | + **3.7-M3** (4) | 3.7-M3 revised: "Return 0 when s is NULL", with a test `longestWord(NULL)` and a null-guard criterion (S; the test decides completion) |
| 2.4.string-terminator | 2.4-M3, 2.7-M3, 2.7-H2 (3) | + **2.4-E5** (4) | 2.4-E5 "Length Until \0" (walk to the terminator, no `strlen`) is released in place of 2.4-E3 ("Zero Every Element", an int array, no string) |

Effect of the substitutions on the other pools (computed with and without `SUBSTITUTED`; no new gaps):

| Pool | Without substitutions | With them |
|---|---|---|
| 1.4.store-return | 7 | 6 (−1.4-E3) |
| 1.4.return-not-print | 14 | 13 (−1.4-E3) |
| 3.2.bounds | 10 | 9 (−3.7-E1) |
| 2.4.array-is-pointer | 6 | 5 (−2.4-E3) |
| 2.4.pass-size | 6 | 6 (−2.4-E3, +2.4-E5) |
| 3.2.ptr-arith | 17 | 18 (+3.7-E4) |
| 3.5.no-dangling | 4 | 5 (+3.7-E4) |

Result:
- All 48 pools hold at least 4 released practice activities; the smallest have 4.
- No pool holds an ICV task or an IPC; every tag is allowed for its objective (validator).
- Each added tag has a reason in `alignment.ts` (TAG_DECISIONS).
- 3.7-M3 also gained 1.2.loop-progress, for its pointer walk to the end of the string.

### 13.4 The 1.8 activities (improper 1.5.local-scope)

SO 1.8 may use only the sub-skills of SO 1.3 and 1.5 (RELATED, researcher-defined, unchanged). No new sub-skill was
added.

| Activity | Role | Before | After | Path |
|---|---|---|---|---|
| 1.8-E2 "Early return Skips Work" | Easy practice | 1.5.local-scope | **1.3.call-order, 1.2.use-params**; mandatory no-dead-code criterion | existing tags. A `return` ends the call and the statements after it never run (order of execution and return); the dropped `b` and `c` are unused parameters |
| 1.8-E3 "Discount Lost in a Block" | Easy practice | 1.5.local-scope (the defect was a semicolon after `if`) | **1.5.local-scope** (genuine); mandatory no-shadow criterion | minimal revision: the defect is now `int total = amount - 100;` declared inside the `if`, hiding the outer `total`. Same task, tests, difficulty and objective |
| 1.8-H1 "Grade Pipeline Bugs" | **Hard Task 3 (ICV)**, unchanged | 1.5.local-scope | **1.3.reuse-helpers**; reuse is mandatory; the discarded-computation criterion stays untagged | existing tag. No allowed sub-skill describes a discarded computation (1.4 is not related to SO 1.8), so the criterion is untagged rather than mis-tagged. As an ICV task it is in no pool |

- Difficulty and the Hard arrangement (1.8-H5 Hard Task 1; 1.8-H3 and 1.8-H1 Hard Tasks 2 and 3) are unchanged.
- The tests assert this arrangement.
- `alignment.ts` and the catalogue were updated; the validator checks that the removals were applied.

Note: §12.7 called 1.8-H1 "an ICV task, so in no pool"; that was correct. Earlier drafts of this pass's tests and runtime
driver had labelled it Hard Task 1, and the runtime refused its hint as an ICV task. The labels were corrected; the
system was right.

### 13.5 CAR scope

Exact wording of the documents (read, not edited):
- **Proposal Table 22, CAR row, "Applicable SOs":** "Technical subtopics; SO 3.5, 3.6".
- **Proposal Table 17:** Demonstrated Competency requires "… all mandatory criteria met, CAR of at least 70% …". This
  applies to every objective.
- **SRS glossary, "Specific Objective":** "17 technical instructional subtopics (SO 1.1–1.6, 2.1–2.6, 3.1–3.5) and 6
  integrated performance objectives (SO 1.7, 1.8, 2.7, 2.8, 3.6, 3.7)".

Decision (from that wording, not from a new assumption):
- **Research CAR** covers the 17 technical subtopics and SO 3.6. SO 3.5 is itself a technical subtopic.
- **Operational CAR** is kept for every objective: Learning Analytics, mastery, and the 70% ICV condition.

Implementation:
- `CAR_RESEARCH_OBJECTIVES` in `recompute.ts`.
- In `indicators_long.csv`, SO 1.7, 1.8, 2.7, 2.8 and 3.7 appear as `CAR-Independent (operational)` /
  `CAR-All (operational)`, with a note. A research dataset filtered on `CAR-Independent` / `CAR-All` holds exactly the
  Proposal's scope.
- `RECOMPUTATION_LOG.txt` lists the scope, and `indicators.json` has `carResearchObjectives`.

Preserved unchanged: the criteria levels, alternatives, final-submission rule, the test-vs-criterion distinction,
missing-data handling, history, and the 70% threshold.

Corrections:
- **Item 18** in PHASE5_DOCUMENT_CORRECTIONS.md was rewritten. §12.2 and §12.22 misread the row as "only SO 3.5, 3.6";
  they now point here.
- The research claims are not broadened. The optional clarification only states what Table 17 already implies.
- No measurement-version identifier exists, so none was invented. The engine and the values are unchanged; only the
  research output labels changed.

### 13.6 Mastery gate (unchanged)

The gate is the R8 rule of §12.6 (engine-2026.12.5):
- ≥ 70%: eligible;
- < 70%: not satisfied;
- missing criterion evidence: **not determined**. It is never 0 or 100 and never waived; the student can supply it with
  another independent submission within the limit.

Evidence:
- `tests/car-gate.test.ts` (10 cases) passes unchanged.
- Runtime, this pass:
  - ICV 1.4: 2/2 + 2/2 → Demonstrated;
  - ICV 1.8: 1.8-H1 7/8 not passed, then 8/8, plus 1.8-H3 7/7 → Demonstrated;
  - ICV 1.2 with every test and mandatory criterion met but CAR 3/5 = 60% → not passed, stays Applying.

### 13.7 Reinforcement and RTA

- **Unchanged:** the RTA formula, eligibility and exclusions (`transferAssignments`), and exhausted-pool reporting.
- **Runtime (isolated):**
  - eligible cycle: unseen check 2.2-E3, RTA 1/1 = 100%;
  - exhausted cycle: all 15 pool activities seen; the check is listed with "pool exhausted" and not counted; RTA Not
    available.
- **Why the new associations suit transfer:** each new pool member exercises the sub-skill in its own scenario, and
  that sub-skill is decided by a test or a mandatory criterion of the activity:
  - void display (1.4-E5) vs. return-instead-of-print (1.4-E2);
  - prototype repair (1.1-M1);
  - a NULL sentence (3.7-M3);
  - terminator walk (2.4-E5).
  No transfer-distance metric was introduced. The checks remain near transfer of the same sub-skill (D6).
- **Observation, not changed:** two value-returning submissions of 1.4-E5 produced no diagnosis, so no reinforcement
  started on 1.4.void-result. The criteria added by the rubric are non-diagnostic by design (§12.18: diagnosis uses the
  authored checks only). The 1.4.void-result pool is therefore reached when a diagnosis names that sub-skill (tests
  tagged with it, authored checks), not from these new criteria. This is a limitation, not a defect introduced here.

### 13.8 Distribution (exactly 207)

| | Easy | Medium | Hard practice | Hard ICV | Total |
|---|---|---|---|---|---|
| Functions (8 objectives) | 24 | 24 | 8 | 16 | 72 |
| Pointers (7) | 21 | 21 | 7 | 14 | 63 |
| Parameter Passing (8) | 24 | 24 | 8 | 16 | 72 |
| **Total** | **69** | **69** | 23 | 46 | **207** |

- Each submodule has 3 Easy, 3 Medium, 1 Hard practice and 2 Hard ICV.
- Totals: 161 practice, 46 ICV, and 15 IPCs (outside the 207).
- The authored bank (345), the unpublished activities, the sequence and the numbering are preserved.
- The validator now also checks the module totals, 161/46, 15 IPCs, and each substitution (same objective and
  difficulty, replaced activity unpublished, replacement not already in the selection). A test mutation (substituting a
  Medium activity) produced 3 failures.
- §12.22's "module split differs" was a misreading: 69/69/69 is the split per difficulty.

### 13.9 Modified files (this section's work)

**Frontend**
- Content:
  - `src/content/bank/functions.ts` (1.4-E2 starter, 1.8-E3 defect);
  - `src/content/bank/pointers.ts` (3.7-M3 NULL case);
  - `src/content/release.ts` (`SUBSTITUTED`);
  - `src/content/rubric.ts`;
  - `src/content/alignment.ts`;
  - `src/content/version.ts`;
  - `src/adaptive/versions.ts` (`RELEASE_ID`).
- `scripts/validate.ts` (distribution and substitution checks).
- Tests:
  - new: `tests/phase5-final-corrections.test.ts` (21);
  - updated: `tests/rubric.test.ts` (1.8-E3 defect rule), `tests/diagnosis.test.ts` (1.4-E2 submission built
    directly), `tests/support/scenarios.ts` (1.4-E5), `tests/indicators.test.ts` (comment).

**Grading service**
- The synced copies (47 files).
- `src/research/recompute.ts` (`CAR_RESEARCH_OBJECTIVES`, labels) and `scripts/recompute-indicators.ts` (log line, JSON
  field).
- Tests:
  - `tests/recompute-phase5.test.ts`: +2 tests (CAR scope);
  - `tests/recompute.test.ts` and `recompute-phase5.test.ts` pin the fixtures to the release and content they were
    generated under (`initial-207-hard-selected-1`, 2026.12.2), so their hand values stay valid.
- `tests/fixtures/research/HAND_CALCULATION.md`.

**Docs**
- This report (§12 pointers and §13), PHASE5_DOCUMENT_CORRECTIONS.md (items 3, 16, 18, 21 revised; 22–23 new),
  RECOMPUTATION.md, DATA_DICTIONARY.md, API_CONTRACT.md, SIMULATED_FEATURES.md.
- RUBRIC_COVERAGE.md and SUBSKILL_ALIGNMENT.md (regenerated).

**Not changed**
- No Java source, migration, database, UI, Proposal, SRS, SDD or RRL.
- No new sub-skill, objective or indicator.

### 13.10 Versions

| Version | Value | Changed? |
|---|---|---|
| CONTENT_VERSION | 2026.12.2 → **2026.12.3** | yes: three revised activities, criteria, tags |
| RELEASE_ID | `initial-207-hard-selected-1` → **`initial-207-hard-selected-1-substituted-1`** | yes: three substitutions |
| ENGINE_VERSION | engine-2026.12.5 | no (adaptive rules, indicator definitions and gate unchanged) |
| MODEL_VERSION / THRESHOLDS_VERSION | `pdm-appendixB-2026.12-1` / `thresholds-2026.12-provisional-2` | no |
| Measurement version | none exists | not introduced (output labels only, §13.5) |

- Runtime attempts are stamped content 2026.12.3 with the new release.
- The data-quality checks are kept. Earlier exports are flagged (other release and other content version, exit code
  2), and incompatible versions are never combined silently.

### 13.11 Automated tests (this machine, 4 Dec 2026)

| Suite | Result |
|---|---|
| Frontend unit (Vitest) | **415 passed**, 33 files (new: `phase5-final-corrections.test.ts` 21) |
| Frontend e2e (Playwright) | **49 passed** |
| Grading service (Vitest) | **46 passed** (`recompute-phase5.test.ts` 12) |
| Backend (JUnit) | **52 passed, 1 skipped** (the live-AI test, no key), 0 failed |
| `DatabaseIntegrityTest`, isolated DB (fresh) | **13 passed** |
| Content validator | **0 problems**; 207/207 with criteria; variants graded: reference 207, alternative 175, failing 207; pools: none below 4 |
| Typecheck, shared-module sync (47 files, `--check`), build, bundle check (no answer lines) | pass |
| Lint (oxlint) | exit 0, 0 errors, 29 warnings (unchanged, pre-existing) |

Solutions graded for each corrected activity (`phase5-final-corrections.test.ts`):
- correct (reference);
- alternative (renamed, index vs. pointer, early return, `!s`);
- incorrect;
- partial;
- passes the tests but fails the requirement: 1.4-E5 returns a value; 2.4-E5 calls `strlen`; 1.8-E3 keeps the shadow;
  1.8-E2 keeps dead code; 1.8-H1 bypasses `curve` or keeps the discarded expression.

3.7-E4 has no test-passing wrong variant: returning the address of a local copy fails both tests (the interpreter detects the dangling pointer), so its mandatory criterion adds CAR evidence without a "tests pass, requirement fails" case.

The **semantic review** of each changed association is the reason column in §13.3 and §13.4 and the `why` in
`alignment.ts`. It was done by the developer and is a technical check. It is not instructor validation.

Blocked or skipped: the live-AI test only.

### 13.12 Runtime (isolated stack)

The stack:
- scratch PostgreSQL 17.12 with the test marker;
- backend on 18080, grading service on 18081, local SMTP sink;
- **new synthetic accounts only** (`@cforge-synthetic.test`).

**32 checks passed, 0 failed:**
- **Catalogue and refusal:** the served catalogue has 3.7-E4, 1.4-E5 and 2.4-E5, and not 3.7-E1, 1.4-E3 or 2.4-E3. The
  four pools have 4 members each and no ICV. The local-scope pool has 1.8-E3 but not 1.8-E2 or 1.8-H1. An evaluation of
  the unpublished 1.4-E3 → 404.
- **Each corrected activity through the real stack:**
  - 1.4-E2: the void starter fails; the reference gets 2/2 and is stamped 2026.12.3 / new release.
  - 1.4-E5: the value-returning version passes all tests but gets 1/2 and is not a success; the reference gets 2/2.
  - 1.8-E3: the workaround gets 3/4 and is not a success; the reference gets 4/4.
  - 1.8-E2: 3/3.
  - 3.7-E4: `&a[n / 2]` passes with 1/2 (the supplementary criterion is unmet).
  - 3.7-M3: without the guard it fails the NULL test; with it, it passes.
  - 2.4-E5: `strlen` gets 2/3 and is not a success; the pointer walk gets 3/3.
- **Phase 4 AI rules:**
  - 1.8-H5 (Hard Task 1): one rule-based Level 1 hint; Level 2 and the AI tutor are refused.
  - 1.8-H1 (ICV): the hint and the AI tutor are refused, before the offer and during it.
- **Gate:** as in §13.6. **RTA:** as in §13.7.
- **Operational CAR:** the app still computes it for 1.8 and 3.7.
- **Recomputation of the runtime export** (queries 1 and 7 run on the scratch DB):
  - exit 0, no evidence problems; two runs gave byte-identical files;
  - with the query-7 list, all 7 synthetic accounts are excluded (130 events);
  - the recomputed CAR equals the app's for every objective of the main account (16 of 16), and the RTA values match;
  - 1.8 and 3.7 are labelled operational.

### 13.13 Documentation corrections

PHASE5_DOCUMENT_CORRECTIONS.md:
- **Item 18 rewritten:** the research CAR scope follows the Proposal (17 technical subtopics + SO 3.6), the operational
  use follows Table 17, and an optional clarification is offered. The wording is quoted exactly.
- **Items 3, 16 and 21:** the evidence was updated (207/207; no pool below 4).
- **Item 22 (new):** the substitution release.
- **Item 23 (new):** the SO 1.8 tag status, including the untagged criterion.

### 13.14 Limitations

- **Not validated by people.** The criteria, tags, pools and the semantic review are technical only. Table 23 still
  requires instructor validation for CAR, and validated scenario equivalence for RTA.
- **Untagged criterion.** 1.8-H1's discarded-computation criterion has no allowed sub-skill. This is a taxonomy limit,
  reported rather than hidden.
- **Non-diagnostic criteria.** The criteria added by the rubric do not drive diagnosis, so the new 1.4.void-result
  criteria do not by themselves start reinforcement (§13.7).
- **Small pools can still be exhausted.** A pool of 4 can still be exhausted by repeated cycles; this is recorded.
- **Earlier data.** Attempts under release `initial-207-hard-selected-1` or content 2026.12.2 and earlier were graded
  against other activity sets and criteria. They are flagged, not merged; whether to use them is a researcher decision.
  The real Phase 4 export still gives exit code 2: 132 unstamped events, and 11 attempts without server provenance or a
  content version. It was rerun twice with identical output, aggregates only, and no email appears in it.
- **Runtime environment.** Runtime ran on an isolated stack only, not on a Supabase test project. `formal_assessment.sql`
  is still not applied to the designated database.
- **No transfer distance.** Objective-level activities record no transfer distance.

### 13.15 Readiness

Technically, the remaining Phase 5 issues of §12 are resolved:
- 207 of 207 released activities have meaningful criteria;
- all 48 pools have at least 4 aligned practice activities;
- the 1.8 tags are corrected without new sub-skills;
- the research CAR follows the Proposal's scope, while operational CAR, the gate and RTA are unchanged;
- the distribution is exactly 207;
- every suite passes;
- the corrected activities behave correctly on a running stack.

This is technical validation. Academic validation (instructor review of criteria and alignment, the researchers'
decision on items 18, 22 and 23 and on earlier data) has not taken place. No claim is made that CForge improves skills.
Phase 6 can start when the researchers decide; it has not been started.
