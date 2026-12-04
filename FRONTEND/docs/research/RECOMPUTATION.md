# Indicator recomputation from the raw evidence log (FR-CCA-12, NFR-REL-07)

The recomputation reads a controlled extraction (CSV files) and computes, for every student, the five primary
indicators (proposal Table 22) and the eleven supplementary indicators (proposal, "Supplementary Adaptive Performance
Indicators"; SRS FR-CCA-06). It uses the same engine (`buildModel`) and the same indicator functions
(`FRONTEND/src/adaptive/queries.ts`, mirrored in the grading service) as Learning Analytics, so the app and the research
data cannot disagree about a definition. It connects to no database and writes nothing to one. It adds no indicator,
statistic or dashboard: the statistical analysis, the mapping to participant codes and the questionnaires stay outside
CForge.

## Run it

1. Make a controlled extraction ([CONTROLLED_EXTRACTION.md](CONTROLLED_EXTRACTION.md)). You need the files of query 1
   (events) and query 7 (synthetic test accounts; an export with only the header row is fine). Recognise the synthetic
   file by its header `student_id, created_at, category`.
2. From `BACKEND/grading-service`:

   ```
   npx tsx scripts/recompute-indicators.ts --events <query 1 CSV> --synthetic <query 7 CSV> --out <new folder> \
       --from 2027-01-11T00:00:00+08:00 --to 2027-02-22T00:00:00+08:00
   ```

   The dates above are placeholders. `--from` and `--to` are the measurement window ("the formal intervention period"):
   the study sets them, not CForge. Leave both out to use the whole extraction. `--release` names the expected release
   (default: the current `RELEASE_ID`).
3. Keep the output folder with the extraction, in the study's protected storage, never in the repository: it holds
   student UUIDs (no names or emails). The script refuses to write into a folder that already holds a recomputation.

Exit code 0: done, no evidence problem. **Exit code 2: done, but the evidence checks found a problem**: unreadable rows,
duplicate event ids, a non-reproducible result, events without a version stamp, events of another release, attempts
without server provenance, attempts on activities outside the release, or attempts evaluated under a content version
other than the current one (their rubric criteria differ, so CAR is not comparable; Phase 5 completion pass). The problems are listed on the second line of
`RECOMPUTATION_LOG.txt`. Whether such records may be used is the researchers' decision; the script does not drop them.

## What it does

- Excludes every event of the accounts listed in query 7 (synthetic test accounts are not participants). They appear in
  no output file; only their number is logged.
- Folds each student's events up to `--to`, giving the state at the end of the window. Indicators count only evidence
  recorded at or after `--from` and before `--to`. Events at or after `--to` are not folded and are counted in
  `eventsAfterWindow`.
- **Progress resets (Phase 5 decision).** The app keeps showing only what follows a student's last reset (operational
  behaviour, unchanged). The research values count the evidence in the window **before and after** every reset
  (`researchModel`, `src/adaptive/research.ts`): each segment between resets is folded with the same engine, and the
  segments are merged. An activity attempted on both sides is one activity with one list of submissions, so it is
  counted once, its first success is the earliest one and CAR reads its final submission in the window, wherever it
  falls; skill-check runs are renumbered in time order, so D15's "first completed run in the window" may precede a
  reset. Resets are listed in `resets.csv` and counted in `validation.json`; RTA notes mention them. The effect on each
  indicator is in `HAND_CALCULATION.md` ("Resets and the 16 indicators").
- Keeps formal assessment records out: they are not in query 1 (they live in their own tables, query 5), so they never
  enter the learner model or the indicators. Lab and visualizer visits (`lab_left`, `activity_left`, visualizer events)
  are engagement records: they set the assistance flags and abandonment where the definitions say so, and are never
  counted as competency evidence.
- Folds each log a second time from a copy and checks that the result is identical (NFR-REL-07). Two runs on the same
  files give byte-identical output files; only the time in `RECOMPUTATION_LOG.txt` differs.

## Output

| File | Contents |
|---|---|
| `RECOMPUTATION_LOG.txt` | evidence problems (line 2), time, engine and threshold versions, window, SHA-256 of both input files, the evidence checks, the number of values not available |
| `validation.json` | the evidence checks (below) |
| `indicators_long.csv` | one row per student, indicator and scope: `student, indicator, scope, n, d, value, status, note` |
| `missing_data.csv` | every row of `indicators_long.csv` whose status is `not available`, with the reason |
| `activities.csv` | one row per student and attempted activity: classification, completion time, unsuccessful submissions (all and before the first success), rubric criteria and tests of the final submission, abandonment |
| `transfers.csv` | one row per near-transfer check tried (D6): remediation, cycle, sub-skill, origin and transfer activity, time the check became due, first time the student saw the activity, whether the activity exercises the sub-skill (`exercises_sub_skill`), how many released practice activities of the sub-skill were still unseen when the check fell due (`unseen_at_assignment`; 0 = pool exhausted), eligibility and the reason when not counted |
| `resets.csv` | one row per progress reset of a student: `student, reset, reset_at` |
| `skill_checks.csv` | one row per skill-check run: completion time, inside the window or not, presented / correct / incorrect / skipped, and which run is used (D15) |
| `indicators.json` | all values in full |

`value` is a percent to two decimals (rates), or a mean to two decimals (ARC, hint dependency). In Learning Analytics
percentages are rounded to whole percents; the research output keeps two decimals.

### Missing data: 0 versus "not available"

| Situation | Research output | Learning Analytics |
|---|---|---|
| Denominator is zero (nothing in scope) | `value` empty, `status = not available`, `note = denominator is zero: nothing in scope` | **Not available** |
| CAR: attempted activities, but none with recorded rubric criteria (evaluated before criteria were recorded) | not available, `note = not available: none of the N attempted activities recorded rubric criteria …`; never 0 and never 100 | **Not available** |
| CAR: some activities without recorded criteria | the others are counted; the note says how many were left out | value over the others |
| Evidence in scope, none successful | `value = 0`, `status = available` | 0% (or 0 for ARC) |
| RTA with no eligible near-transfer activity tried | not available, with the D6 reason, the number not counted and pending | **Not available**, same reason |
| No completed skill check (in the window) | not available, with the reason | **Not available** |
| Trace/memory submission recorded without `predictions` (before Phase 5) | left out of tracing accuracy; counted in `note` as missing | left out |
| Misconception never reinforced | `after` not available | not shown |

A rate is never reported as 0 when its denominator is zero. Student B and student E of the hand-calculated dataset
check both cases (`HAND_CALCULATION.md`).

### Evidence checks (`validation.json`)

| Check | Meaning |
|---|---|
| `rows`, `unreadableRows`, `duplicateEventIds` | rows read; rows without an id, student, type, readable time or JSON payload; repeated event ids (not used) |
| `syntheticStudentsExcluded`, `syntheticEventsExcluded` | records left out because the account is a synthetic test account |
| `byCategory`, `byType` | event counts per D3 category and per type |
| `eventsAfterWindow` | events at or after `--to` (not folded) |
| `eventsWithoutVersions`, `eventsOfOtherReleases`, `versionStamps`, `studentsWithMixedReleases` | events recorded before version stamps existed; events stamped with a release other than `--release`; counts per full version stamp (release, engine, content, model, thresholds); students whose events span releases. Keep analysed data on one release (D22) |
| `attemptsNotServerReported`, `attemptsOnUnknownActivities` | attempts without server provenance (recorded before Phase 1); attempts on activities outside this release |
| `attemptContentVersions`, `attemptsOfOtherContentVersions` | attempts per content version (`none` = no stamp); attempts evaluated under another content version than the current one. The rubric criteria recorded on such an attempt are those of its own version: they are used as recorded (never re-graded or invented), and the check flags that CAR mixes rubric definitions |
| `progressResets`, `studentsWithResets` | resets in the extraction and the students who reset |
| `eventsWithSharedTimestamp` | events with the same time as another of the same student: their order is the order of the file |
| `deterministic` | a second fold gave identical indicators |

The checks cover the events folded (everything before `--to`, including events before `--from`, because they set the
state at the start of the window).

## Measurement rules

Terms (proposal, Evaluation B), applied to every indicator:

- **Attempted**: at least one evaluated submission in the window (Run is not a submission). Identical resubmissions
  (`duplicateOf`) are counted once.
- **Completed**: a submission passed every test case and every mandatory concept criterion. `completedAt` is the first
  such submission.
- **Independent / guided** (per activity): guided when assistance was used on a submission up to the first success, or
  on any submission when the activity was never completed. Assistance = hints, tutor questions, narration, concept
  references, and on a predict activity the visualizer before passing or a revealed answer (`assistance` on the
  attempt, decided by the server). AI tutor answers and rule-based hints both count as assistance; which one answered
  is recorded separately (`ai` category, query 6).
- **Repeated attempts**: every submission is kept. Submissions after the first success are not retries, do not change
  the classification and do not enter ARC (D31-a). CAR reads the final submission in the window, as its definition says.
- **Abandoned**: attempted, not completed, and left (FR-CCA-08), with the leave inside the window.
- **Scope**: the primary indicators and the activity-based supplementary indicators use the 207 objective-level
  activities; the 15 integrated challenges are reported apart (skill integration, knowledge transfer).

### D6: near-transfer activity for RTA

The near-transfer activity of a reinforcement cycle is the **check** that follows the quick check and a practice round:
a released practice activity (not a reserved verification task, not an integrated challenge) that exercises the
reinforced sub-skill, other than the interrupted activity, to be solved without help.

It is **eligible** only when all of these hold, each read from the evidence:

| Condition | Evidence |
|---|---|
| Distinct from the interrupted (origin) activity | `transfer_activity ≠ origin_activity` |
| Previously unseen: never opened or attempted before the check became due | `first_seen_at ≥ assigned_at` (first `activity_opened` or attempt of that activity; time the practice round ended) |
| Same skill, different scenario | the activity exercises the reinforced sub-skill (content tags) and is a different activity, with its own scenario |
| Not an independent verification task, hidden activity or integrated challenge | the pool excludes reserved activities and challenges |
| Assigned by the reinforcement cycle | recorded as the cycle's check in the remediation |

When every activity of the pool had been seen, the engine still gives a seen activity as the check so the student can
continue. That try is listed in `transfers.csv` and is **not counted**. The reason recorded is, in this order of
precedence:

| `not_counted_reason` | When |
|---|---|
| `the resumed (interrupted) activity, not a transfer activity` | the check is the origin activity |
| `not a released practice activity (verification task or integrated challenge)` | a reserved task or a challenge |
| `does not exercise the reinforced sub-skill` | the activity is not tagged with the sub-skill nor with a sub-skill founded on it (the same test as the reinforcement pool) |
| `pool exhausted: every released practice activity of the sub-skill had been seen before the check fell due` | no unseen activity was left in the pool (`unseen_at_assignment = 0`) |
| `seen before the assignment (not unseen)` | the student had opened or attempted it, although unseen ones were left |

While a check is due and the pool is exhausted, the app and the research output say so before the fallback is tried
(`transferUnavailable`: "pool exhausted: no unseen released practice activity of the reinforced sub-skill is left …"),
and `rta.exhausted` counts such cycles. A resumed interrupted activity is never a transfer activity.

RTA = transfer activities completed independently ÷ transfer activities assigned × 100 (proposal Table 22). Assigned =
eligible checks **tried** in the window: the proposal excludes unattempted activities from denominators, so a check
that became due but was not tried is reported as `pending`, not counted. Regression reinforcement (R13) assigns no
transfer activity and is not part of RTA. When no eligible check was tried, RTA is **not available**.

Content check (released bank, Phase 5 completion pass): every one of the 48 sub-skills has at least 2 released practice
activities tagged with it, so a practice round and a different unseen check are possible. The earlier top-up of 11
pools with untagged activities of the objective was **removed**: an activity enters a pool only when it exercises the
sub-skill (tag decisions with their evidence in `src/content/alignment.ts`; table in
[SUBSKILL_ALIGNMENT.md](SUBSKILL_ALIGNMENT.md)). Four pools stay below 4 activities and may be exhausted on a second
cycle (content gap, reported): 1.1.declaration-parts (3), 1.4.void-result (2), 3.5.null-guard (3),
2.4.string-terminator (3). Reinforcement may also use contextual activities of dependent objectives that exercise a
sub-skill founded on the reinforced one; those count as exercising it.

### D10: SCR and CAR

| | SCR | CAR |
|---|---|---|
| Numerator | activities completed | rubric criteria satisfied on the final evaluated submission |
| Denominator | activities attempted | rubric criteria applicable on that submission (mandatory and supplementary) |
| Unit and scope | per module; reported for independent activities (primary), guided activities, and all | per objective; primary value over independent activities, also over all |
| Eligible activities | objective-level activities attempted in the window | the same, if they have rubric criteria |
| Criteria | completion = all tests + all mandatory criteria | the activity's rubric criteria (`checks`), each decided by deterministic evidence: a structural rule on the parsed program (names free), one element of a prediction or construction (trace, memory, build), the interpreter's leak check, or a source pattern on given names. Test cases are **not** criteria: they decide completion and are kept in `activities.csv` (`final_tests_*`). Passing every test therefore never gives CAR 100% by itself, and a solution with other names or another valid construction meets the same criteria |
| Visible / hidden tests | both decide completion | not counted |
| Failed submissions | an attempted activity never completed counts in the denominator only | counted when it is the final submission |
| Repeated submissions | the activity counts once | only the final submission in the window counts; identical repeats are ignored |
| Partial results | not completed | each satisfied criterion counts |
| Missing records | nothing attempted → not available | no attempted activity with recorded criteria → not available, with the reason; attempts without recorded criteria (evaluated before criteria were recorded) are counted in `withoutCriteria`, never as 0% or 100% |
| Content version | | criteria are those recorded with the attempt; attempts of another content version are flagged (exit code 2) |
| Period | window | window |

SCR-Independent is completed ÷ attempted among the activities classified independent; it is not the Independent
Completion Rate (independently completed ÷ all attempted), which the proposal defines separately.

Rubric coverage (content 2026.12.3, release `initial-207-hard-selected-1-substituted-1`): all 207 released activities
have rubric criteria (528 criteria: 313 mandatory, 215 supplementary). Earlier, content 2026.12.2: 206 of 207 (523: 311
mandatory, 212 supplementary), 3.7-E1 without one; 3.7-E1 is now unpublished and 3.7-E4 is released in its place
(PHASE5_REPORT §13). Full table: [RUBRIC_COVERAGE.md](RUBRIC_COVERAGE.md). The criteria are technically validated (content validator, unit
tests); they have not been reviewed by instructors or researchers, which Table 23 requires for CAR.

**Research scope of CAR (Proposal Table 22, "Applicable SOs": "Technical subtopics; SO 3.5, 3.6").** The technical
subtopics are SO 1.1–1.6, 2.1–2.6 and 3.1–3.5 (SRS glossary), so the research CAR covers those 17 objectives and SO 3.6
(`CAR_RESEARCH_OBJECTIVES` in `recompute.ts`). CAR is still computed for every objective with rubric criteria, because
the app uses it operationally (Learning Analytics, mastery, the 70% verification condition of Table 17). In
`indicators_long.csv` the rows of SO 1.7, 1.8, 2.7, 2.8 and 3.7 are named `CAR-Independent (operational)` and
`CAR-All (operational)`, with a note that they are outside the research scope; their values and missing-data reasons
follow the same rules. Filtering on `CAR-Independent` / `CAR-All` gives exactly the Proposal's scope.
`RECOMPUTATION_LOG.txt` lists the scope and `indicators.json` carries it as `carResearchObjectives`. No measurement
version identifier exists in CForge; the change is in the output labelling only (engine, thresholds and values are
unchanged), so none was introduced.

**Verification CAR (R8 gate, 70%).** The gate pools Σ satisfied ÷ Σ applicable criteria recorded on the qualifying
verification submissions, with the same rule. Missing evidence is never 0% or 100%: a qualifying submission without
recorded criteria leaves the decision pending ("not decided yet"), and a later independent pass on the same activity
within the submission limit supplies it. When the limit leaves no way to supply it, that activity stops qualifying and
the usual conditions decide. Below 70% with the other conditions met: not passed; verification is offered again after
renewed independent evidence (FR-IV-06). The threshold is unchanged.

### D15: skill-check run used for research

The research value is the **first completed skill-check run whose answers and completion all fall inside the window**.
All runs stay recorded (`skill_checks.csv`); a later run is never preferred, even with a better score; runs are never
combined; synthetic accounts and runs outside the window are excluded. When no run qualifies, the value is **not
available**. The skill check is a diagnostic learning activity, not the formal pre/post assessment (FR-FAM), whose
records are separate and are not read here.

### D31: operational choices in the supplementary indicators

| Decision | Selected approach | Justification | Implementation | Validation |
|---|---|---|---|---|
| D31-a (confirmed) | Assistance used after an activity's first success does not make it guided; it is recorded separately (`hintsAfterCompletion`); ARC ignores post-completion submissions | A completed activity's outcome is fixed at its first success; the ARC fix in the audit | `activityRecords` (`counted` = submissions up to the first success) | hand-calculated student A (#14, #26); `indicators.test.ts` "assistance after completion" |
| D31-b | Hint dependency = the student's hint requests on attempted objective-level activities up to the activity's first success, ÷ attempted activities; mean of each activity's highest level (0 when none) | "Mean hints and mean highest guidance level per attempted activity" | `supplementaryIndicators` §3 | student A (0.17 / 0.17, 1 after completion) |
| D31-c (confirmed) | Conceptual understanding = correct ÷ presented over the D15 run and quick-check items. Skipped = presented, not correct. An item never presented (withheld after a failed prerequisite, FR-DIAG-04) is not counted and not incorrect; correct, incorrect, skipped and not presented are reported apart | "Correct prediction/explanation items ÷ items presented" | `researchSkillCheck`, `supplementaryIndicators` §4 | student A run 1 (1/3; 31 not presented); `indicators.test.ts` never-presented test |
| D31-d (retained) | Tracing prompts = the expected output lines (trace) and memory boxes (memory); correct = those predicted correctly; extra predicted lines are not prompts | "Correct step/value predictions ÷ prediction prompts" | `predictionCounts` (server), `supplementaryIndicators` §5 | student A 5/6, student E 0/6; runtime check on the isolated backend |
| D31-e (retained) | Own-error opportunity = an activity (not a fix task) with an unsuccessful submission before completion; fixed = then completed independently. Seeded = each attempted fix task | "Independently fixed errors ÷ error opportunities (seeded or own)" | `supplementaryIndicators` §6 | student A (seeded 1/2, own 2/3) |
| D31-f (retained) | Misconception opportunity = a submission on an activity exercising the signature's sub-skill (its objective when it has none); split at the signature's first reinforcement | "Signature occurrences ÷ opportunities, before vs. after reinforcement" | `supplementaryIndicators` §8 | student A (not available before and after) |

No material issue was found in D31-d to D31-f. Their limits: D31-d gives every line the same weight; D31-e counts one
opportunity per activity, not per error; D31-f depends on the sub-skill tags of the content.

## Indicator definitions

Common to all: **period** = the window (`--from` ≤ time < `--to`); **excluded** = synthetic accounts, events before the
events at or after `--to`, identical resubmissions as separate attempts (events before a progress reset are
included, see above); **missing data** = not
available when the denominator is zero (above). The examples are from `HAND_CALCULATION.md`.

### Primary indicators (proposal Table 22; RQ3)

| Indicator | Definition and purpose | Formula (numerator ÷ denominator) | Source data | Eligible / excluded records | Repeated attempts | Example | Objective |
|---|---|---|---|---|---|---|---|
| SCR | Share of attempted activities completed, per module; breadth of practical performance (benchmark ≥ 80% independent) | completed ÷ attempted × 100; independent, guided and all | `attempt` (`passed`, `assistance`) | objective-level activities attempted in the window / challenges | once per activity | A, functions: 5 ÷ 6 = 83.33%; independent 4/5 = 80% | all SOs, per module |
| CAR | Share of applicable rubric criteria satisfied on the final submission, per objective; quality of concept use (≥ 70%) | Σ satisfied ÷ Σ applicable × 100; independent and all | `attempt` (`checksPassed/Total`), content checks | attempted activities with criteria / activities without criteria (counted apart), challenges | final submission in the window | A, 1.1: 4 ÷ 5 = 80%, 2 without criteria | research: the 17 technical subtopics and SO 3.6 (Table 22); the other objectives are reported as operational |
| HLCR | Share of attempted Hard activities completed independently (≥ 70%) | Hard completed independently ÷ Hard attempted × 100 | `attempt`, difficulty | Hard objective-level activities / challenges | once per activity | A: 0/1 = 0% | SO 1.7, 2.7, 3.6 |
| ARC | Unsuccessful submissions per completed activity (≤ 2); read with the abandonment rate | Σ unsuccessful submissions before the first success ÷ completed activities | `attempt` | completed activities / submissions after the first success | identical repeats once; post-success submissions excluded | A: 4 ÷ 5 = 0.8; D: 0 ÷ 15 = 0 | SO 1.8, 2.8 |
| RTA | Share of assigned near-transfer activities completed independently after reinforcement (≥ 70%) | eligible checks completed independently ÷ eligible checks tried × 100 | remediation events, `activity_opened`, `attempt` | eligible checks (D6) / seen-before checks (reported), untried checks (pending), resumed origin activity | one check per reinforcement cycle | C: 1 ÷ 1 = 100%; D: not available, 1 not counted | SO 3.5, 3.7 (all remediation cycles) |

### Supplementary indicators (proposal; SRS FR-CCA-06)

| Indicator | Definition and purpose | Formula | Source data | Eligible / excluded records | Repeated attempts | Example | Use |
|---|---|---|---|---|---|---|---|
| Independent Completion Rate | Practice solved without help | independently completed ÷ attempted × 100 | `attempt` | objective-level activities / challenges | per activity | A: 4 ÷ 6 = 66.67%; D: 15/16 | Engine; RQ3 |
| Guided vs. independent performance | Fading of dependence on help, per objective | independent successes ÷ attempted; guided successes ÷ attempted; `completed_at` per activity for any time split | `attempt` | per objective | per activity | A, 1.1: 66.67% / 16.67% | Engine; RQ3 |
| Hint dependency | Reliance on guidance | hints ÷ attempted activities; Σ highest level ÷ attempted activities | `assist` (hint), `attempt` | hints up to the first success / hints after completion (reported apart) | per activity | A: 0.17 / 0.17; 1 after completion | Engine (R4, R14); RQ3 |
| Conceptual understanding | Accuracy of the student's model | correct ÷ presented items (D15 run + quick checks) | `diagnostic_*`, `quickcheck_response` | D15 run, quick checks in the window / later runs, items not presented | first completed run only | A: 1 ÷ 3 = 33.33% (run 2 not used) | Engine; descriptive |
| Execution tracing accuracy | Reading program semantics | Σ correct predictions ÷ Σ prompts | `attempt.predictions` (trace, memory) | predict submissions with `predictions` / without (missing) | every distinct submission | A: 5 ÷ 6 = 83.33%; E: 0/6 = 0% | Engine; descriptive (SO 1.3) |
| Error correction ability | Independent debugging | independently fixed ÷ opportunities; seeded, own, all | `attempt` | fix tasks; other activities with a failure before completion | per activity | A: 3 ÷ 5 = 60% | Engine; RQ3 (SO 1.8, 2.8, 3.5) |
| Performance consistency | Stability of a competency | distinct activities completed independently, per objective | `attempt` | per objective | per activity | A, 1.1: 4 | Engine (R3, R8) |
| Misconception recurrence | Persistence of a misconception | occurrences ÷ opportunities, before and after the first reinforcement | misconception records, `attempt` | submissions on activities with the sub-skill | every distinct submission | A: not available | Engine (R6, R7); RQ2 |
| Skill integration performance | Combining competencies | challenges completed independently ÷ attempted, overall and by category | `attempt` on challenges | integrated challenges | per challenge | A: 1 ÷ 2 = 50% | Engine (R10); RQ3 |
| Knowledge transfer | Near vs. far application | challenges completed independently ÷ attempted, by transfer distance | `attempt` on challenges | challenges (the tasks that record a distance, FR-IC-05) | per challenge | A: near 1/1, far 0/1 | RQ3 |
| Abandonment rate | Context for ARC and SCR | abandoned ÷ attempted × 100 | `attempt`, `activity_left` | objective-level activities | per activity | A: 1 ÷ 6 = 16.67% | Engine (R5) |

Not indicators: functional correctness (tests passed ÷ tests run) is shown in Learning Analytics only; lab and
visualizer use, response times and AI interaction records are engagement data.

## Learning Analytics versus the research output

Intentional differences (same functions, different inputs):

| | Learning Analytics | Research recomputation |
|---|---|---|
| Window | none: everything after the last reset | the study's window, before and after resets |
| Students | the signed-in student | every student in the extraction except synthetic accounts |
| Rounding | whole percents | two decimals |
| Versions | not shown | events without versions or of another release flagged (exit code 2) |
| Records | the live event log | the extraction files only |

## Verification

`BACKEND/grading-service/tests/recompute-phase5.test.ts` (10 tests, fixture `events-phase5.csv`, hand calculation
"Phase 5 cases" in `HAND_CALCULATION.md`) adds criterion-level CAR (supplementary criteria, an attempt without recorded
criteria, tests passed without a mandatory criterion), memory predictions, a reset with evidence on both sides, the
exhausted pool and the content-version flag. `BACKEND/grading-service/tests/recompute.test.ts` (13 tests) runs the recomputation on a hand-calculated dataset
(`tests/fixtures/research/`, calculation in `HAND_CALCULATION.md`): five synthetic students and a synthetic test
account, covering first-attempt success, several failures before success, a failure after success, incomplete,
independent and guided activities, assistance after completion, correct and incorrect predictions, a skipped item and a
repeated skill check, an eligible transfer and a seen activity given as the check, missing records, zero performance,
synthetic and window exclusion, and events without a version or of another release. `FRONTEND/tests/indicators.test.ts`
(19 tests) and `FRONTEND/tests/car-gate.test.ts` (10 tests) check the same definitions and the verification gate through
the services.

## Phase 6 run (4 December 2026, isolated test database)

The script and the indicator definitions were **not changed** in Phase 6.

**Data:** the extraction of the isolated PostgreSQL 17 test cluster after the Phase 6 runtime suites. That is 508
events from synthetic accounts only, all stamped `initial-207-hard-selected-1-substituted-1 | engine-2026.12.6 |
2026.12.3`.

| Run | Synthetic list (query 7 file) | Students | Excluded | Indicator rows | Second fold identical |
|---|---|---|---|---|---|
| Research run (normal) | the 32 synthetic accounts | 0 | 32 accounts, 508 events | 0 | yes |
| Test-only inclusion | an empty file with the same header | 32 | 0 | 1,985 (685 "Not available", each with its reason in `missing_data.csv`) | yes |

**Test-only inclusion** works by giving the script an empty synthetic list, so the exclusion rule is untouched. It must
never be used for research output. Its log states the input list and its SHA-256, so the two runs cannot be confused.

**Comparison with the expected values.** Each run of the Phase 5 runtime scenario suite (three runs went into this
database) creates one valid transfer and one transfer whose pool was exhausted. The recomputation gives:
- 6 rows in `transfers.csv`, all for 3.1.address-of;
- 3 eligible, completed independently: RTA 1/1 = 100 for those three students;
- 3 not counted with the reason "pool exhausted: every released practice activity of the sub-skill had been seen
  before the check fell due": RTA "Not available".

This is the same rule as hand-calculation students T and X ("Transfers: valid, invalid, exhausted" in
`HAND_CALCULATION.md`). Evidence: `phase6-evidence/recompute-exclusion-LOG.txt`, `recompute-test-inclusion-LOG.txt`.
The hand-calculated fixture tests (`recompute.test.ts`, `recompute-phase5.test.ts`) pass in the grading-service suite
(46/46).
