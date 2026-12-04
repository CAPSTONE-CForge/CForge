# Hand-calculated dataset for the indicator recomputation

`events.csv` and `synthetic.csv` have the format of controlled-extraction queries 1 and 7. The data is **synthetic**: five
made-up students and one synthetic test account, with fixed UUIDs. It checks the arithmetic and the measurement rules; it
is not a realistic learning path (for example, student A attempts challenges without their prerequisites).

- Students A, B and E and the synthetic account were written event by event.
- Students C and D need a real remediation cycle (repeated mistake, quick check, practice round, check), so their events
  were produced once through the services and then fixed in the file: event ids kept (remediation ids derive from them),
  times replaced in order, one minute apart. Their expected values below are counted from the listed events, not taken
  from the software.

Measurement window used by the tests: from `2026-12-01T00:00:00Z` to `2026-12-10T00:00:00Z`. Percentages: exact values
to two decimals as written in `indicators_long.csv`; in the app they are rounded to whole percents.

Rules applied (RECOMPUTATION.md): an activity is attempted with one evaluated submission; identical resubmissions count
once; completed = all tests and all mandatory criteria; guided = assistance on a submission up to the first success
(D31-a); ARC counts unsuccessful submissions before the first success; CAR counts the rubric criteria **recorded on**
the final submission (`checksPassed`/`checksTotal`), and an activity whose final submission recorded none is not counted
(D10); RTA counts eligible near-transfer activities
(the unseen check after reinforcement) that were tried (D6); the skill check used is the first completed run (D15).

## Student A (`…000a`)

| # | Time (2 Dec 2026, UTC) | Event | Notes |
|---|---|---|---|
| 1–3 | 09:00–09:02 | skill check run 1: d1.1a correct, d1.1b **skipped**, d3.4a wrong | |
| 4 | 09:03 | skill check completed | run 1: first completed run |
| 5 | 09:04 | skill check retaken | |
| 6–9 | 09:05–09:08 | run 2: all three correct; completed | better, but **not selected** |
| 10–13 | 10:00–10:03 | 1.1-E2: opened, fails (tests 1/3, criteria 0/1), identical repeat (ignored), passes (3/3, 1/1) | 1 unsuccessful before success |
| 14 | 10:05 | Level 1 hint on 1.1-E2 | **after completion**: E2 stays independent; not counted in hint dependency |
| 15 | 10:10 | 1.1-M2 passes (3/3, 2/2) | first-attempt success |
| 16–17 | 10:20–10:21 | hint on 1.1-M1, then it passes (fix task, no criteria) | guided completion |
| 18–20 | 10:30–10:35 | 1.1-H2: opened, fails (0/3, 0/1), left | incomplete, abandoned |
| 21–22 | 10:40–10:41 | 1.1-E1 (trace): predictions 2 of 3, then 3 of 3 (passes; no criteria) | |
| 23–25 | 10:50–10:52 | 1.1-M3 (fix): fails (1/3, 0/1), fails (2/3, 1/1), passes (3/3, 1/1) | **two failures before success** |
| 26 | 11:00 | 1.1-M2 fails (2/3, 2/2) | **after success**: not a retry; final submission for CAR |
| 27–28 | 11:10–11:20 | IC-1a (near) passes; IC-1c (far) fails | challenges |
| 29 | 11 Dec 09:00 | 1.2-E2 passes | **outside the window** |

Attempted objective-level activities in the window: E2, M2, M1, H2, E1, M3 (6). Completed: E2, M2, M1, E1, M3 (5).
Guided: M1. Rubric criteria recorded in the events: E2 1, M2 2, H2 1, M3 1; M1 and E1 recorded none. (The file was
written under content without criteria for M1 and E1. Content 2026.12.2 gives them criteria, but CAR reads what was
recorded, so these expected values do not change and no criterion result is invented for history.)

| Indicator | Hand calculation | Expected |
|---|---|---|
| SCR-All, functions | 5 ÷ 6 | 83.33% |
| SCR-Independent, functions | not guided: E2, M2, H2, E1, M3; completed 4 | 4/5 = 80% |
| SCR-Guided, functions | M1 completed | 1/1 = 100% |
| SCR, pointers and params | nothing attempted | not available |
| CAR-All and CAR-Independent, 1.1 | final submissions: E2 1/1, M2 2/2, H2 0/1, M3 1/1 → 4 ÷ 5; M1 and E1 not counted | 80%; 2 activities without criteria |
| HLCR | H2 attempted, not completed | 0/1 = 0% |
| ARC | E2 1 + M2 0 + M1 0 + E1 1 + M3 2 = 4 ÷ 5 completed (#26 excluded) | 0.8 |
| RTA | no near-transfer activity | not available |
| Independent Completion Rate | E2, M2, E1, M3 ÷ 6 | 66.67% |
| Independent / guided successes, 1.1 | 4 of 6 / 1 of 6 | 66.67% / 16.67% |
| Hint dependency | counted: M1's hint (before its success) = 1 ÷ 6 = 0.17; highest levels 1 ÷ 6 = 0.17; E2's hint after completion: reported, not counted | 0.17 / 0.17; 1 after completion |
| Conceptual understanding, skill check | run 1: presented 3 (1 correct, 1 incorrect, 1 skipped); 34 − 3 = 31 items of the skill check not presented (not counted) | 1/3 = 33.33%; run 2's 100% not used |
| Conceptual understanding, quick check | none | not available |
| Execution tracing accuracy | (2 + 3) ÷ (3 + 3) | 83.33% |
| Error correction, seeded | fix tasks M1 (guided), M3 (fixed independently) | 1/2 = 50% |
| Error correction, own | E2 (fixed), H2 (not), E1 (fixed) | 2/3 = 66.67% |
| Error correction, all | 3 ÷ 5 | 60% |
| Performance consistency, 1.1 | E2, M2, E1, M3 | 4 (of 6 attempted) |
| Misconception recurrence | d3.4a (run 1) opens 3.4 `subskill:3.4.ptr-levels`; no submission on an activity with that sub-skill; never reinforced | before: not available; after: not available |
| Skill integration, all and IC-1 | IC-1a ÷ 2 | 50%; IC-2 to IC-5 not available |
| Knowledge transfer | near 1/1; far 0/1 | 100% / 0% |
| Abandonment rate | H2 ÷ 6 | 16.67% |

Without a window (#29 included): 7 attempted, 6 completed; Independent Completion Rate 5/7 = 71.43%; SCR-All functions
6/7 = 85.71%; ARC 4/6 = 0.67.

## Student B (`…000b`): missing records

Opened 1.1-E2 and never submitted, no skill check: every rate is **not available** (never 0); ARC not available; the
skill check not available ("no completed skill check").

## Student C (`…000c`): eligible near-transfer activity (4 Dec 2026)

| Time | Event |
|---|---|
| 08:00–08:13 | M1 and M2 of 1.1, 1.2, 1.3, 1.4, 1.5, 3.1, 2.1 pass (14 activities) |
| 08:14–08:15 | 2.2-E1 fails twice with the same mistake (two different submissions) |
| 08:16 | quick check on sub-skill 3.1.address-of answered wrong: weakness confirmed, reinforcement starts |
| 08:17 | practice round: 2.2-E2 passes → the round ends; **the check becomes due (08:17)** |
| 08:18 | 2.2-E3, first seen now (after 08:17), passes without help → **near-transfer activity, eligible, completed independently** |
| 08:19 | 2.2-E1 resumed and passes → the interrupted activity: **not** a transfer activity |

RTA = 1 ÷ 1 = **100%** (origin 2.2-E1; sub-skill 3.1.address-of; transfer activity 2.2-E3, objective 2.2, distance near).
Also: 17 attempted, 17 completed, no assistance: Independent Completion Rate 17/17 = 100%; ARC = 2 ÷ 17 = 0.12; HLCR not
available (no Hard activity).

## Student D (`…000d`): a previously attempted activity used as the check (5 Dec 2026)

Same start as C up to the quick check (08:00–08:16). Then all 16 activities of the reinforcement pool are opened
(08:17–08:32, including 2.2-E2 at 08:27). 08:33: 2.2-E2 passes (practice round) → the check becomes due at 08:33. 08:34:
2.2-E2 again (a different, passing submission): the engine accepts it as the check because every pool activity had been
seen, but the student had opened and attempted it before the check became due → **not counted**.

RTA: 0 eligible → **not available**; 1 assignment not counted. Also: 16 attempted (2.2-E1 incomplete), 15 completed, no
failure before any success except on 2.2-E1 (not completed) → ARC = 0 ÷ 15 = **0** (zero retries, not "not available");
the 08:34 submission is after 2.2-E2's success and is not a retry. Independent Completion Rate: 15 of 16 completed without help = 93.75%.

## Student E (`…000e`): zero performance and version problems (6 Dec 2026)

| Time | Event |
|---|---|
| 08:00 | opened 1.1-E1: **no version stamp** |
| 08:01 | 1.1-E1 (trace) fails, predictions 0 of 3: stamped with an **earlier release** (`all-345-reserved-h4h5-provisional`) |
| 08:02 | 1.1-E1 fails again (different submission), predictions 0 of 3, current release |

| Indicator | Expected |
|---|---|
| Execution tracing accuracy | 0 ÷ 6 = **0%** (zero performance, not "not available") |
| SCR-All and SCR-Independent, functions | 0/1 = 0%; SCR-Guided not available |
| Independent Completion Rate | 0/1 = 0% |
| ARC | not available (nothing completed) |
| CAR, 1.1 | not available: none of the 1 attempted activities recorded rubric criteria (never 0, never 100) |
| Error correction, own / all | 0/1 = 0%; seeded not available |
| Abandonment rate | 0/1 = 0% (not left) |
| Skill check | not available |

## Synthetic test account (`…00ff`)

Listed in `synthetic.csv` (query 7): its attempt is excluded and appears in no output.

## Evidence validation (window applied)

| Check | Hand count | Expected |
|---|---|---|
| rows | A 29 + B 1 + C 20 + D 35 + E 3 + synthetic 1 | 89 |
| students | A, B, C, D, E | 5 |
| synthetic excluded | 1 account, 1 event | 1 / 1 |
| events by category | every event but the synthetic one | active 88 |
| events after the window | A #29 | 1 |
| events without a version stamp | E 08:00 | 1 |
| events of another release | E 08:01 | 1 |
| students with more than one release | E (earlier release, current release, none) | 1 |
| version stamps | current stamp 85 (A 28, B 1, C 20, D 35, E 1); earlier stamp 1; none 1 | 85 / 1 / 1 |
| attempts not server-reported, unknown activities, duplicate ids, unreadable rows, shared timestamps | | 0 |
| a second fold identical | | yes |

## Phase 5 cases (`events-phase5.csv`, `tests/recompute-phase5.test.ts`)

Written event by event (generator kept outside the repository; the file is the reference). Every attempt carries the
rubric counts that the grader records (`checksPassed`/`checksTotal`, mandatory and supplementary criteria together) and
a full version stamp. Window as above.

### Student F (`…00f1`, 7 Dec 2026): criterion-based CAR, memory predictions

| # | Time | Event | Tests | Criteria | Notes |
|---|---|---|---|---|---|
| 1 | 08:00 | 1.1-E2 opened | | | |
| 2 | 08:01 | 1.1-E2 fails | 1/3 | 0/2 | |
| 3 | 08:02 | 1.1-E2 passes | 3/3 | 1/2 | the unmet criterion is supplementary: completed, CAR 1/2 |
| 4 | 08:03 | 1.1-M2 passes | 3/3 | 4/4 | |
| 5 | 08:04 | 1.1-M1 (fix) passes, content **2026.12.1** | 2/2 | 0/0 | evaluated before criteria were recorded: left out of CAR, flagged |
| 6 | 08:05 | 3.1-E3 | **2/2** | 2/3 | every test passes, a **mandatory** criterion unmet: **not completed** |
| 7 | 08:06 | 3.1-E1 (memory) fails, predictions 1 of 2 | 0/1 | 1/2 | |
| 8 | 08:07 | 3.1-E1 passes, predictions 2 of 2 | 1/1 | 2/2 | |
| 9 | 08:08 | Level 1 hint on 3.1-M1 | | | |
| 10 | 08:09 | 3.1-M1 passes | 3/3 | 3/3 | guided |

| Indicator | Hand calculation | Expected |
|---|---|---|
| CAR, 1.1 (all = independent) | E2 1/2 + M2 4/4 = 5/6; M1 not counted (1 of 3 without criteria) | 83.33% |
| CAR-All, 3.1 | E3 2/3 + E1 2/2 + M1 3/3 = 7/8 | 87.5% |
| CAR-Independent, 3.1 | E3 2/3 + E1 2/2 = 4/5 (M1 guided) | 80% |
| SCR, functions | E2, M2, M1 completed, all independent | 3/3 = 100%; guided not available |
| SCR, pointers | all: E1 and M1 completed of E3, E1, M1 = 2/3; independent: E1 completed of E3 and E1 = 1/2; guided: M1 1/1 | 66.67% / 50% / 100% |
| HLCR | no Hard activity | not available |
| ARC | E2 1 + E1 1 = 2 unsuccessful ÷ 5 completed (E2, M2, M1, E1, 3.1-M1) | 0.4 |
| Independent Completion Rate | E2, M2, 1.1-M1, E1 ÷ 6 attempted | 66.67% |
| Execution tracing (memory predictions) | (1 + 2) ÷ (2 + 2) | 75% |
| Hint dependency | 1 hint ÷ 6 activities; highest levels 1 ÷ 6 | 0.17 / 0.17 |
| Error correction | seeded: 1.1-M1 fixed independently 1/1; own: E2 yes, 3.1-E3 no, 3.1-E1 yes = 2/3; all 3/4 | 100% / 66.67% / 75% |

### Student G (`…00f2`, 8 Dec 2026): a progress reset in the middle

| # | Time | Event | Tests | Criteria |
|---|---|---|---|---|
| 1–3 | 07:50–07:52 | skill check run: d1.1a right, d1.1b wrong, completed | | |
| 4 | 08:00 | 1.1-E2 fails | 1/3 | 0/2 |
| 5–6 | 08:01–08:02 | hint on 1.1-M2, then it passes (guided) | 3/3 | 4/4 |
| 7 | 08:03 | 1.1-H2 passes | 4/4 | 2/2 |
| 8 | 08:04 | **progress reset** | | |
| 9 | 08:05 | 1.1-E2 passes | 3/3 | 2/2 |
| 10 | 08:06 | 1.1-H2 fails (after its success) | 2/4 | 1/2 |
| 11–12 | 08:07–08:08 | 1.1-M1 fails, then passes | 1/2, 2/2 | 1/2, 2/2 |
| 13–15 | 08:10–08:12 | skill check run: both right, completed | | |

Research values (both sides of the reset; each activity once):

| Indicator | Hand calculation | Expected |
|---|---|---|
| Activities | E2 (#4, #9), M2, H2 (#7, #10), M1 | 4 |
| SCR, functions | all 4/4; independent E2, H2, M1 = 3/3; guided M2 1/1 | 100% / 100% / 100% |
| CAR-All, 1.1 | final submissions: E2 2/2 (#9), M2 4/4, H2 **1/2 (#10, after the reset)**, M1 2/2 = 9/10 | 90% |
| CAR-Independent, 1.1 | E2 2/2 + H2 1/2 + M1 2/2 = 5/6 | 83.33% |
| HLCR | H2 completed independently (#7, before the reset) | 1/1 = 100% |
| ARC | E2 1 (#4, before the reset, before its first success) + M1 1 = 2 ÷ 4 completed; #10 is after H2's success: not a retry | 0.5 |
| Independent Completion Rate | E2, H2, M1 ÷ 4 | 75% |
| Hint dependency | 1 ÷ 4 | 0.25 / 0.25 |
| Abandonment | none left | 0/4 = 0% |
| Skill check (D15) | runs renumbered by time: run 1 (before the reset) is the first completed run in the window: 1/2 | 50% (run 2: 2/2, not used) |

Operational values (the app: after the reset only): E2 completed, H2 attempted (#10) not completed, M1 completed → SCR
2/3; HLCR 0/1 = 0%; ARC 1 ÷ 2 = 0.5; CAR 2/2 + 1/2 + 2/2 = 5/6 = 83.33%; skill check: the run after the reset, 2/2.

### Validation of the Phase 5 file

| Check | Hand count | Expected |
|---|---|---|
| rows | F 10 + G 15 | 25 |
| progress resets / students with resets | G #8 | 1 / 1 |
| attempts per content version | 2026.12.2: F 7 + G 7 = 14; 2026.12.1: F #5 | 14 / 1; flagged (exit code 2) |

### Transfers: valid, invalid, exhausted

| Case | Source | Expected |
|---|---|---|
| Valid | student C: 2.2-E3 unseen at 08:17, tried 08:18, solved without help | eligible; RTA 1/1 = 100% |
| Invalid: resumed origin | C 08:19: 2.2-E1 | not a transfer record (the resumed activity) |
| Exhausted | student D: all 16 pool activities opened 08:17–08:32, before the check fell due (08:33); 0 unseen when due | reason "pool exhausted: …"; `unseen_at_assignment` 0; RTA not available, 1 not counted, 1 exhausted |
| Invalid: other reasons | `FRONTEND/tests/indicators.test.ts` (resumed activity, verification task, activity not exercising the sub-skill, seen activity) | each recorded with its reason, none counted |

### Verification CAR (R8 gate, 70%; `FRONTEND/tests/car-gate.test.ts`)

Two reserved Hard activities of SO 1.1 (H1, H3) passed independently after SO 1.1 reached Applying Independently;
the recorded criteria per case:

| Case | H1 | H3 | Pooled | Expected |
|---|---|---|---|---|
| above | 4/5 | 5/5 | 9/10 = 90% | Demonstrated |
| equal | 3/5 | 4/5 | 7/10 = 70% | Demonstrated (at the threshold) |
| below | 3/5 | 3/5 | 6/10 = 60% | not passed; offered again after renewed evidence |
| completion, low accuracy | 1/6 | 6/6 | 7/12 = 58% | not passed (both activities completed) |
| mixed sizes | 2/2 | 5/10 | 7/12 = 58% (not the mean of rates, 75%) | not passed |
| no evidence | 0/0 | 0/0 | none | not decided: not Demonstrated, not "not passed"; the offer stays open |
| partial evidence | 0/0 | 5/5 | undecided | not decided |
| evidence supplied later | 0/0, then a new independent pass 4/5 | 5/5 | 9/10 = 90% | Demonstrated |
| evidence no longer possible | 0/0 on the last allowed submission | 5/5 | H1 does not qualify | not passed (not waived) |

Runtime (isolated stack, Phase 5 completion pass): ICV 1.2-H5 2/3 and 1.2-H3 1/2, both passed with every test and
mandatory criterion: pooled 3/5 = 60% → not passed, "code accuracy on them was 60%, below the 70% needed".

### Resets and the 16 indicators

Operational (the app): every indicator is computed from the events after the last reset only. Research: from the
window's events on both sides, merged as in RECOMPUTATION.md. Effect per indicator:

| Indicator | Research reading across a reset |
|---|---|
| SCR | an activity attempted on both sides is attempted once; completed if any submission in the window succeeded |
| CAR | the final submission in the window, wherever it falls (G: H2 #10 after the reset) |
| HLCR | completed independently if the first success, on either side, was independent (G: H2 #7) |
| ARC | unsuccessful submissions before the first success, across the reset; later ones are not retries (G: #10) |
| RTA | transfer assignments of both sides; a cycle ended by the reset is not continued (its check, if never tried, is not counted) |
| Independent Completion Rate | per activity, as SCR |
| Guided vs. independent | per activity, as SCR |
| Hint dependency | hints up to the first success, on either side |
| Conceptual understanding | D15: the first completed run in the window, possibly before the reset (G: run 1); quick checks of both sides |
| Execution tracing | every distinct predict submission of both sides |
| Error correction | opportunities per activity, as SCR |
| Performance consistency | distinct activities completed independently, both sides |
| Misconception recurrence | records of the same objective and signature merged; occurrences and opportunities of both sides |
| Skill integration | challenges per activity, as SCR |
| Knowledge transfer | challenges per activity, by distance |
| Abandonment | abandoned in some segment and never completed in the window |

Repeat after a reset: the same activity attempted again (G: E2, H2) is the same activity; an identical resubmission is
counted once whichever side it is on.

### Research scope of CAR (final Phase 5 corrections; `tests/recompute-phase5.test.ts`, built in the test)

Proposal Table 22, CAR row, "Applicable SOs": "Technical subtopics; SO 3.5, 3.6". The technical subtopics are SO 1.1–1.6,
2.1–2.6 and 3.1–3.5 (SRS glossary), so the research scope is those 17 objectives and SO 3.6 (18).

One synthetic student (`…00c1`, 4 Dec 2026), current release and content version, three independent first-try passes
with the criteria recorded on the submission:

| # | Activity | Objective | Kind of objective | Criteria satisfied ÷ applicable | Row name in `indicators_long.csv` | Value |
|---|---|---|---|---|---|---|
| 1 | 1.1-E2 | 1.1 | technical (research) | 2 ÷ 2 | `CAR-All` | 100 |
| 2 | 3.6-E1 | 3.6 | integrated, listed in Table 22 (research) | 1 ÷ 2 | `CAR-All` | 50 |
| 3 | 1.8-E2 | 1.8 | integrated, not listed (operational) | 2 ÷ 3 | `CAR-All (operational)` | 66.67 |

- The app's operational CAR (`primary.car`) still has all three objectives: 1.1 2/2, 1.8 2/3, 3.6 1/2 (whole percents 100,
  67, 50).
- Only the 1.8 rows carry the note "operational only … outside the research CAR scope". The values and missing-data
  reasons are computed in the same way in both scopes.
- The `-Independent` rows are the same here, because every pass was independent.

The runtime recomputation of this pass (isolated stack, PHASE5_REPORT §13.12) checks the same labelling on real
evaluations. For the synthetic student who passed ICV 1.8:
- `CAR-All (operational)` 1.8 = 34/34;
- `CAR-Independent (operational)` 1.8 = 28/28: 34 − 6 criteria, because the guided Hard Task 1 (1.8-H5, 6 criteria) is left out;
- `CAR-All (operational)` 3.7 = 3/4 (3.7-E4 with 1 of 2, its supplementary pointer-arithmetic criterion unmet; 3.7-M3
  with 2/2).

### Other cases covered elsewhere

| Case | Where |
|---|---|
| Memory predictions | F #7–8 (75%); runtime: 1.5-E1 0/1 then 1/1, 3.1-E1 2/2 recorded by the server |
| Missing data | B (all not available), E (CAR not available with the reason) |
| Synthetic exclusion | `…00ff` above; runtime: every synthetic account excluded with query 7 |
| Invalid versions | E (no stamp, earlier release); F #5 (earlier content version) |
| Guided / independent | A (M1), F (3.1-M1), G (M2) |

## Phase 6 check (4 December 2026)

No new fixture and no changed expectation. The hand-calculated cases above are unchanged, and their tests pass (grading
service 46/46).

The Phase 6 runtime data (isolated test database, synthetic accounts, test-only inclusion) was compared with the
transfer rules of "Transfers: valid, invalid, exhausted":
- each eligible, unseen, independently completed check counted as RTA 1/1 = 100;
- each check given after the pool was exhausted was listed but not counted, so RTA is "Not available" with the reason.

Result: 3 and 3 rows, as expected (`FRONTEND/docs/research/RECOMPUTATION.md`, "Phase 6 run").

The Phase 6 engine change (engine-2026.12.6: diagnosis only) changes none of the values in this file, because the
fixtures are event files with recorded results, not re-graded submissions.
