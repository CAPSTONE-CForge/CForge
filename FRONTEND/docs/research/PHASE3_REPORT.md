# Phase 3 report: content release, laboratories and interpreter

Branch `VERONA_BRANCH`, uncommitted, on top of Phases 1 and 2 (also uncommitted) and `82225e3`. Report date: 3 December 2026.
**CForge is not research-ready.** Phase 3 is implemented and passes its automated tests. Nothing in it has been
researcher-validated. No database was created, changed or migrated.

Status words: **implemented** = code written; **technically validated** = passes automated tests on this machine;
**researcher-validated** = accepted by the researchers or instructors (nothing yet).

## 1. Corrections

| # | Requirement IDs | Before | After | Status |
|---|---|---|---|---|
| 1 | FR-ACT-06, proposal 7.2.4 | All 345 authored activities published | The initial release publishes **207**: E1–E3 and M1–M3 of each of the 23 objectives, and three of its five authored Hard activities selected as in §7 (`content/release.ts`). The 345-activity bank is kept and still fully validated; unreleased activities are not in the catalogue, not recommended, and both servers answer `404` for them (reading and submitting) | technically validated |
| 2 | FR-IV-02, D4 | Reserved pair H4, H5 (outside a 207 release) | Each objective's three released Hard activities are arranged as **Hard Task 1** (ordinary Hard practice) and **Hard Tasks 2 and 3** (the two reserved verification activities, offered in that order), selected by the rules in §7 (initial release: 3 Easy, 3 Medium, 1 Hard practice, 2 Hard reserved, as D4 states). The validator checks the arrangement and that each verification activity is a code or fix task with at least three tests, two of them hidden | technically validated |
| 3 | FR-PG-02 | Laboratories had an "Edit the code freely" editor that ran student code | Removed. A laboratory runs only its prepared program, built from the controls; the code panel says "Prepared simulation, not your program". Running one's own code stays in the activity workspace (FR-EXE-01) | technically validated |
| 4 | FR-PG-04, FR-PG-10 | "Your guess (optional, not saved)" | A prediction typed before the first run of a visit is recorded in the `lab_run` event (`prediction`, at most 300 characters) and shown next to the answer after the run. It never changes a status or difficulty. Backend and test servers refuse a longer prediction or any other field (`422`) | technically validated |
| 5 | FR-PG-01, Appendix C, **D1** | SO 1.2 shared "Arguments in, value out" with SO 1.3 | New SO 1.2 experiment **"Fill in the function body"**: the header `int bigger(int a, int b)` is fixed; the student picks one of three prepared bodies (if/else, local variable, and a Learn-by-Breaking body with a path that has no return) and changes the arguments. SO 1.3 keeps "Trace the call order" and "Arguments in, value out". The sub-skill `1.2.use-params` now recommends the new experiment. 17 technical objectives, 18 experiments | technically validated |
| 6 | FR-EXE-03 | Bit-fields, variadic functions and inline assembly gave unrelated syntax or "undeclared" errors; `<pthread.h>`, `<threads.h>`, `<stdarg.h>` and `#include "file"` were silently accepted; file I/O gave several "undeclared" errors | One `E_UNSUPPORTED` diagnostic that names the construct: bit-fields, variadic user functions (and `stdarg.h`), threads (headers and `pthread_`/`thrd_`/`mtx_`/`cnd_` names), inline assembly, file input/output (`FILE`, `fopen`, `fprintf`, … when the program does not declare them itself), multiple source files. Enum, union, goto, function-like macros and VLAs were already rejected and are now tested | technically validated |
| 7 | FR-EXE-04, **D9** | No output limit (a program could print without bound until the step limit) | Output is capped at **10,000 characters**; the run stops with `E_OUTPUT_LIMIT` and an explicit message. Already as D9 states and now tested: 200,000 steps; 256 KiB simulated heap (`0x5000`–`0x45000`), allocation beyond it returns `NULL`; 1,200 recorded steps with the notice "Only the first … steps are recorded for display" | technically validated |
| 8 | FR-EXE-09 | A step-limit stop was a runtime error only | `RunResult.timedOut`, `EvaluationDTO.timedOut` and the `attempt` event's `timedOut` are set when a test run exceeds the step limit; the result is unsuccessful and still reported as a probable infinite loop | technically validated |
| 9 | (defect, Phase 2) | The backend's `LearningService` still called the old one-argument `activity(id)` in three places (hint events, opened/left events, drafts) after Phase 2 changed it to `activity(student, id)`. The Phase 2 backend test run used classes compiled by the editor's Java extension, so this was not caught | The three calls pass the student. A clean `javac` build (`mvn -o clean test`) compiles and passes. As a result, opening a reserved activity, recording a hint for it, or saving a draft for it is refused while the activity does not count toward verification, as for reading it | technically validated |

Version stamps: `RELEASE_ID` = `initial-207-hard-selected-1` (earlier in this phase `initial-207-reserved-h2h3-provisional`; Phase 2 `all-345-reserved-h4h5-provisional`);
`CONTENT_VERSION` = `2026.12.1` (was `2026.11.1`). `ENGINE_VERSION`, `MODEL_VERSION` and `THRESHOLDS_VERSION` are
unchanged (no adaptive rule changed). The interpreter has no version of its own; see D25.

## 2. Files

New: `FRONTEND/src/content/release.ts`, `FRONTEND/tests/phase3.test.ts`, `FRONTEND/e2e/labs.spec.ts`,
`BACKEND/cforge-backend/src/test/java/com/cforge/backend/progress/LabRunEventTest.java`, this report.

Changed (frontend):
- content: `src/content/{server,catalog,verificationPool,labs,subskills,challenges,version}.ts`;
- engine: `src/engine/c/{parser,interpreter}.ts`, `src/engine/grading/evaluate.ts`;
- adaptive: `src/adaptive/versions.ts`, plus wording in `src/adaptive/{fold,queries,types}.ts` and `src/state/store.ts` ("345" → "207");
- types: `src/services/api/types.ts`;
- pages: `src/pages/Labs.tsx` (free editor removed, prediction recorded); `src/pages/Module.tsx` and `src/pages/Integrated.tsx` (counts and wording only);
- validator: `scripts/validate.ts` (release checks added);
- unit tests: `tests/{adaptive,verification-rule,phase1,phase2,rules-r4-r12-r14,escalation,challenges,content,labs}.test.ts`;
- test support: `tests/support/{scenarios,memoryServices}.ts`;
- e2e: `e2e/{verification,rules,new-student,challenges,scenarios,animations,pointer-arrows}.spec.ts`;
- docs: `docs/API_CONTRACT.md`, `docs/research/DATA_DICTIONARY.md`, and a correction note in `docs/research/PHASE2_REPORT.md`.

Changed (grading service):
- `src/dispatch.ts`: formal forms are checked against the whole bank, and the timeout flag is added to the attempt;
- `tests/dispatch.test.ts`: release and timeout tests;
- the shared mirror is re-synced (43 files).

Changed (backend): `LearningService` (the `lab_run` prediction check; the three `activity(student, …)` calls).

Tests that used unreleased ids were moved to released activities with the same role (for example 1.1-E4 → 1.1-E3,
1.1-M4 → 1.1-H1, 1.6-E4 → 1.6-E2). The two visualizer e2e tests that typed their own programs into the laboratory
editor now type them into the activity workspace (1.1-M2), where running one's own code belongs.

## 3. Test results (this machine, 3 Dec 2026)

| Suite | After Phase 2 | Now |
|---|---|---|
| Frontend unit (Vitest) | 202 | **228 passed** (+25 Phase 3 tests, +1 laboratory coverage test) |
| Frontend e2e (Playwright) | 43 | **44 passed** (laboratory spec added; 9 specs updated) |
| Backend (JUnit, clean `javac` build) | 24 (see correction 9) | **27 passed** (+3 lab-run checks, mocks only); DatabaseIntegrityTest skipped (no test database) |
| Grading service (Vitest) | 17 | **19 passed** (+1 release, +1 timeout) |
| Typecheck; lint (0 errors, existing warnings only); content validation (0 problems, 345 authored, 207 released, every sub-skill has released practice material); bundle check (0 of 450 answer lines); shared-module sync | pass | pass |

The bundle check first failed. The new experiment's header `int larger(int a, int b) {` matches a line of a formal
assessment fixture's answer. The function was renamed to `bigger`, and the check passes.

Pre-existing, not changed: the grading service's `npm run typecheck` names a missing `tsconfig.tools.json` (its
`tsc -b` passes).

## 4. Not validated / remaining issues

- **Existing histories**: attempts on activities outside the release (E4, E5, M4, M5, H4, H5) stay in the log. The
  engine ignores them (checked: no error; statuses and counts use released activities only). This is another reason to
  collect research data on one release only (D22).
- **Laboratories open already run**, paused at step 1, so a student can step through before predicting (D24). The
  recorded prediction is the one typed before the student's first own run.
- Prediction text is free text typed by students (D27).
- Any later change to the selection in §7 is a new `RELEASE_ID`; research data must stay on one release (D22).
- The in-memory test server checks reserved activities on reading but not on drafts or opened events; the backend now
  checks all three (correction 9). Test-only difference.
- **Your running backend and grading service must be rebuilt and restarted.** Nothing was listening on 8080 at the time
  of the clean build. If you use the editor's Java build, check that it reports no errors in `LearningService.java`.
- Still open from Phase 2: FR-DIAG-05 (D14), FR-RM-15 (needs approval), the foundational-item flag, D21.

**Documentation changes to report (no document was edited):**
- **Under D7 (decision D1):**
  - Appendix C Table C-1 would list "Fill in the function body" for SO 1.2 and "Arguments in, value out" for SO 1.3 only.
  - The note "The experiment 'Arguments in, value out' serves both SO 1.2 and SO 1.3" would be dropped.
  - There are now 18 experiments for the 17 playgrounds.
- **Under the previously deferred D8 correction (decision D9):**
  - FR-EXE-04 and UC AF3 would state the values: a 200,000-step limit, a 256 KiB simulated heap with `NULL` beyond it, a 10,000-character output limit with an explicit error, and 1,200 recorded steps with a truncation notice.
  - FR-EXE-09's timeout flag is `timedOut` on the evaluation and the attempt record.

## 5. Matrix rows changed

| Requirement | Now |
|---|---|
| FR-ACT-06 | Implemented, technically validated (207 released) |
| FR-IV-02 | Implemented, technically validated (Hard Tasks 2 and 3 of each objective reserved, §7) |
| FR-PG-01 | Aligned with D1 (17 technical objectives covered; SO 1.2 has its own experiment) |
| FR-PG-02 | Implemented, technically validated |
| FR-PG-04 | Implemented, technically validated (D24 reading) |
| FR-PG-05, FR-PG-09 | Partially checked: the new experiment has a Learn-by-Breaking body that produces a warning and a defined run |
| FR-PG-10 | Implemented, technically validated |
| FR-EXE-03 | Implemented, technically validated |
| FR-EXE-04 | Implemented, technically validated (D9 values) |
| FR-EXE-09 | Implemented, technically validated |

## 6. Decisions

| ID | Recommended resolution | Basis | Alternatives | Research consequence |
|---|---|---|---|---|
| D24 (new) | Keep laboratories opening paused at step 1 (no UI redesign); record only the prediction typed before the student's first own run, as formative evidence | FR-PG-04, FR-PG-10; constraint not to redesign the UI | Hide playback until a prediction is entered or the student runs it | Predictions may be informed by stepping first; do not use them as a measure of prior knowledge |
| D25 (new) | Set `CFORGE_SOFTWARE_VERSION` on every deployment so grading behaviour (interpreter limits, unsupported constructs) is traceable | FR-ACT-10 | Add a separate interpreter version to the stamp | With `software: dev`, data cannot show which interpreter graded an attempt |
| D27 (new) | Treat lab predictions as free text that may contain personal information; screen them during controlled extraction (D3) | Constraint on participant information; D3 | Replace free text with a fixed choice per experiment | Affects how predictions can be shared or analysed |

D20 is resolved by the Hard task selection in §7: Hard Task 1 practice, Hard Tasks 2 and 3 verification, by order,
difficulty, complexity and alignment with the objective. Easy and Medium are activities 1–3 of their level.

## 7. Hard task selection

Each objective has five authored Hard activities (H1–H5). Three are released, arranged as follows:
- **Hard Task 1:** ordinary Hard practice (Level 1 hint, no concept reference, Table 15).
- **Hard Task 2:** the first Independent Competency Verification activity, offered first.
- **Hard Task 3:** the second verification activity, the more demanding of the two.

The two not selected stay authored, unpublished and validated.

**Rules applied:**

1. A verification task is a code or fix task with at least three tests, at least two of them hidden. The result
   cannot be reached from visible output alone.
2. A verification task enforces the objective's own skill through its tests or concept checks, for example:
   - the prototype checks of SO 1.1, which only H1–H3 have;
   - the recursion checks of SO 1.6 (H1, H2, H5);
   - the leak checks of SO 3.3 (H1, H5);
   - the const checks of SO 2.3.
3. The verification tasks are the most demanding aligned tasks, measured by the code to write, the functions
   involved, and the conditions and edge cases.
4. Each verification task uses a different technique or situation from the practice task and from the other
   verification task.
5. The practice task is an aligned task of moderate complexity. Authored order breaks ties.

Selection measures, per task: tests and hidden tests, concept checks, solution lines, lines the student writes,
functions, and the sub-skills tagged. Every verification task below has three or four tests, two or three of them hidden.

| Module | Objective | Hard Task 1 (practice) | Hard Task 2 (verification 1) | Hard Task 3 (verification 2) |
|---|---|---|---|---|
| Functions | 1.1 Function Declaration and Prototyping | H2 Library Fine Calculator | H1 Temperature Converter Module | H3 Three Helpers, One Order Total |
| Functions | 1.2 Function Definition and Implementation | H1 Letter Grade | H5 Shipping Cost Tiers | H3 Greatest Common Divisor |
| Functions | 1.3 Function Invocation and Control Flow | H1 Final Bill Pipeline | H3 Command Dispatcher | H2 Count Primes with a Helper |
| Functions | 1.4 Return Values and Void Functions | H1 Count Vowels | H5 Validate a PIN | H3 Report and Total |
| Functions | 1.5 Variable Scope and Lifetime | H3 Piggy Bank | H5 Level Timer with a Global Limit | H1 Running Average |
| Functions | 1.6 Basic Recursion and Base-Case Termination | H3 Palindrome Check | H2 Count a Value in an Array | H1 Recursive GCD |
| Functions | 1.7 Independent Modular Program Design | H2 Change Maker | H5 Inventory Reorder | H3 Text Analyzer |
| Functions | 1.8 Efficient Control-Flow and Scope Reasoning | H5 Calls in the Wrong Order | H3 Scope and Return Mix-Up | H1 Grade Pipeline Bugs |
| Pointers | 3.1 Pointer Declaration, Initialization, and Dereferencing | H4 Capitalize Through a char Pointer | H1 Pointer to the Larger | H2 Increment Three Counters |
| Pointers | 3.2 Pointer Arithmetic and Array Traversal | H3 String Length by Pointer Difference | H5 Is It Sorted? | H1 Reverse in Place |
| Pointers | 3.3 Dynamic Memory Allocation and Deallocation | H2 Filter Even Numbers | H1 Average Pipeline | H5 Count Unique with a Scratch Buffer |
| Pointers | 3.4 Double Pointers and Multi-Level Indirection | H3 Point at the Best | H4 Move to the End | H1 Create an Array, Report Success |
| Pointers | 3.5 Debugging Memory Faults and Invalid Dereferences | H5 Guarded Average | H2 Safe String Copy | H1 Three Faults in One Function |
| Pointers | 3.6 Independent Pointer and Memory Management | H3 Matrix as One Block | H1 Merge Two Sorted Arrays | H4 Split into Words Count |
| Pointers | 3.7 Transferable Memory-Model Reasoning | H3 Two-Sum Positions | H4 Interleave Strings | H1 Stack of Plates |
| Parameter Passing | 2.1 Pass-by-Value Mechanics | H1 XP for the Next Level | H2 Normalize an Angle | H4 Digital Root |
| Parameter Passing | 2.2 Simulated Pass-by-Reference Using Pointers | H1 Minutes to Hours | H5 Withdraw Safely | H2 Sort Three in Place |
| Parameter Passing | 2.3 Read-Only Access with Const-Qualified Parameters | H1 Maximum of a const Array | H4 Uppercase Copy | H2 Word Count |
| Parameter Passing | 2.4 Passing Arrays and Null-Terminated Strings | H2 Remove a Value | H1 Reverse a String | H5 Most Frequent Value |
| Parameter Passing | 2.5 Passing Struct Instances by Value and Pointer | H2 Cheapest Item | H3 Transfer Between Accounts | H5 Simplify a Fraction |
| Parameter Passing | 2.6 Function Pointers as Callback Parameters | H1 Find First Matching | H5 Count Characters by Rule | H2 Sort with a Comparator |
| Parameter Passing | 2.7 Independent Parameter Strategy Selection | H2 Parse a Time String | H1 Bank Statement | H3 Top Scorer |
| Parameter Passing | 2.8 Reduced Trial-and-Error Signature Adjustment | H1 Three Mismatches | H2 Inventory Adjust | H5 const Contract Broken |

Totals are unchanged: 69 Easy, 69 Medium, 69 Hard (23 practice + 46 verification), 207 in all.

**Examples of the reasoning:**
- **SO 1.1:** H4 and H5 have no prototype check, so a student could pass them by moving the definitions above `main`.
  Verification therefore uses H1 and H3, which check every prototype.
- **SO 1.6:** H3 and H4 have no recursion check, so a loop would pass them. Verification uses H2 and H1, which require
  recursion.
- **SO 3.3:** verification uses the two tasks with leak checks (H1, H5). The practice task H2 returns heap memory to
  its caller, which is a different ownership situation.
- **SO 3.7 and 2.7:** the tasks with a single hidden test (3.7-H2, H5; 2.7-H4, H5) are not used for verification.

Tests: `tests/phase3.test.ts` checks the arrangement for all 23 objectives (order, reservation, distinct tasks, task
kind and hidden tests), that Hard Task 1 is ordinary practice with a Level 1 hint, and that verification offers Hard
Task 2 before Hard Task 3 and reaches Demonstrated after both. Results after this change: frontend unit **230 passed**,
grading service **19 passed**; see §3 for the other suites.

