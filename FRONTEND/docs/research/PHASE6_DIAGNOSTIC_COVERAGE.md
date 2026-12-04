# Phase 6: diagnostic coverage of the 48 sub-skills

Technical validation only. It shows what the grader and the adaptive engine do with deliberately wrong submissions. It
says nothing about how well CForge diagnoses real students, and no instructor has reviewed these results yet.
Content 2026.12.4, engine engine-2026.12.7, release `initial-207-hard-selected-1-substituted-1` (Phase 6 completion,
4 December 2026). The engine-2026.12.6 version of the data is kept as `phase6-evidence/*-engine-2026.12.6.*`.

## 1. Method

- **Static channel inventory:** `FRONTEND/scripts/diagnostic-matrix.ts` reads the code itself, for each sub-skill:
  - the compiler/runtime codes mapped to its error patterns (`DIAG_TO_PATTERN`, `HARNESS_TO_PATTERN`);
  - the diagnostic criteria tagged with it;
  - whether the trace-divergence finder can name it;
  - the released activities whose tests carry its tag;
  - its diagnostic and quick-check items;
  - its reinforcement pool (`activitiesFor`);
  - how many objectives depend on its objective (the prerequisite trigger).
- **Mutation probe:** `FRONTEND/scripts/diagnostic-coverage.ts` applies 21 realistic mistake operators to the reference
  solution of every released objective-level code/fix activity, one occurrence at a time. Trace and memory activities get
  one wrong element. Every variant is graded by the real grader and its diagnosis recorded.
  - 937 variants: 641 identified, 226 unidentified, 70 still pass (engine-2026.12.6 with 19 operators: 905 variants,
    652 / 184 / 69). The drop in "identified" is intended: B6-14 stopped naming a test tag from an all-tests-failed
    submission without corroboration, which removed 30 attributions, 11 of them to the partially supported sub-skills.
  - The two new operators (B6-15): `drop-static` (a static local declared without `static`) and `ignore-param` (the
    last parameter of a two-parameter, single-return function replaced by a constant).
  - Data: `phase6-evidence/diagnostic-matrix.json`; summary: `phase6-evidence/diagnostic-probe-summary.txt`.
  - Rerun: `npx tsx scripts/diagnostic-coverage.ts --out probe.json`, then
    `npx tsx scripts/diagnostic-matrix.ts probe.json --out matrix.json --md table.md`.
- **Probe limits:** an operator expresses one plausible form of a mistake. "Named for another mistake" counts variants of
  a different operator that were attributed to this sub-skill. Some of these are legitimate readings of the same slip,
  for example dropping a `*` in a 3.4 activity is a pointer-level error. A probe pass is not proof of correct diagnosis
  for real students.

## 2. The nine capabilities

| # | Capability | How CForge provides it | Where it varies per sub-skill |
|---|---|---|---|
| 1 | Collect evidence | graded submissions: compiler/runtime diagnostics, tests, rubric criteria, execution trace; items | channels column below |
| 2 | Identify the sub-skill | `diagnose.ts`, in signal order: diagnostics → failed tests' tags (when every test fails, only with a failed diagnostic criterion or the trace agreeing, B6-14) → failed diagnostic criteria → trace divergence (including the design comparison of B6-15) → signature/harness; otherwise "unidentified" (no invented diagnosis) | channels; probe |
| 3 | Distinguish it from others | pattern priority, "only candidate / shared by every failed test" rule, cause before consequence (B6-02), compile failures not diagnosed (B6-01) | probe "named for another mistake"; limitations |
| 4 | Trigger action | own objective: targeted feedback, frequent-error tracking, R6 extra explanation at the 2nd occurrence, weak-skill activity selection (`pickActivity`). Prerequisite (in the dependent objective's closure, or its foundation): a cross-module remediation cycle; first occurrence on an already applied prerequisite gives a hint first, a repeat opens it | dependents column |
| 5 | Select aligned activities | `practicePool`: released practice activities tagged with the sub-skill (no top-up, never ICV) | pool size (all 48 ≥ 4) |
| 6 | Assist | sub-skill explanation and guiding question, hints, AI tutor rephrasing curated guidance (not on Hard), playground demo where one exists | uniform |
| 7 | Reassess | cycle: quick check (quick-check items, else diagnostic items, else straight to the round), then an unseen near-transfer check; own objective: unseen practice and verification | reassessment column |
| 8 | Continue | resume of the interrupted activity (integration stage when it still fails; R12 cycle limit returns it) | uniform |
| 9 | Return when it recurs | watch on an applied prerequisite (hint, then quick check on the repeat), misconception recurrence and regression rules | uniform (Learner E, `tests/phase6-learners.test.ts`) |

Capabilities 6, 8 and 9 are architecture-wide: they do not depend on the sub-skill. A sub-skill of an objective that no
other objective depends on gets no cross-module cycle. This applies to the leaf objectives 1.6, 3.4, 2.3 and 2.6, so
they need no quick-check item. Their reassessment is the objective's own unseen practice and verification.

Classification rule:
- **Fully supported:** at least one specific channel (an error pattern, a diagnostic criterion or trace divergence); a
  pool of at least 4; a reassessment path; and probe confirmation or tagged tests.
- **Partially supported:** evidence only through test tags or trace predictions, with a pool of at least 4.
- **Unsupported:** no channel.

Result: **43 fully, 5 partially, 0 unsupported** (engine-2026.12.6: 41 / 7 / 0).
- Moved to fully supported: 1.2.use-params and 1.5.lifetime, which gained a specific channel (B6-15, B6-16).
- Still partially supported: 1.1.declaration-parts, 1.3.nested-calls, 3.5.read-fault, 2.1.return-new-value and
  2.2.pointer-and-return. The reasons are in §6. None was moved by relabelling: each would need a channel that singles
  its mistake out, and none of them has a code-level signature that the grader can observe without new content.

## 3. Coverage table

| Sub-skill | Diagnostic Evidence | Trigger Conditions | Reinforcement Activities | Test Result | Remaining Limitation | Classification |
|---|---|---|---|---|---|---|
| 1.1.prototype | compiler/runtime: E_NO_PROTOTYPE; diagnostic criteria on 9 activities; test tags on 9 activities; items: 2 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 22 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 8 released practice activities; reassessment: quick check | probe: 1 variants of its own mistake → 0 named correctly; named for another mistake: 0 | — | fully |
| 1.1.signature-match | compiler/runtime: E_ARG_COUNT, harness:E_ARG_COUNT; diagnostic criteria on 1 activities; test tags on 1 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 22 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 4 released practice activities; reassessment: quick check | probe: no operator for this sub-skill; named for another mistake: 0 | — | fully |
| 1.1.declaration-parts | test tags on 1 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 22 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 4 released practice activities; reassessment: quick check | probe: 1 variants of its own mistake → 0 named correctly; named for another mistake: 0 | reading skill: evidence from test tags and trace predictions only; since B6-14 the tag is named on an all-tests-failed submission only when a failed diagnostic criterion or the trace agrees, and none singles this skill out | partially |
| 1.2.use-params | trace divergence; test tags on 19 activities; items: 1 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 21 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 15 released practice activities; reassessment: quick check | probe: 26 variants of its own mistake → 11 named correctly; named for another mistake: 3 | named when the reference reads a parameter that the submission never mentions (B6-15). A parameter that is read but used wrongly, a gap in a whole-program activity, or one whose first wrong value appears in another function stays unidentified (15 of 26 ignore-param variants) | fully |
| 1.2.numeric-types | trace divergence; test tags on 1 activities; items: 1 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 21 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 4 released practice activities; reassessment: quick check | probe: 0 variants of its own mistake → 0 named correctly; named for another mistake: 0 | — | fully |
| 1.2.loop-progress | compiler/runtime: E_STEP_LIMIT; test tags on 2 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 21 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 8 released practice activities; reassessment: quick check | probe: 73 variants of its own mistake → 69 named correctly; named for another mistake: 0 | — | fully |
| 1.3.call-order | diagnostic criteria on 1 activities; trace divergence; test tags on 6 activities; items: 1 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 20 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 6 released practice activities; reassessment: quick check | probe: 14 variants of its own mistake → 13 named correctly; named for another mistake: 0 | — | fully |
| 1.3.nested-calls | test tags on 7 activities; items: 1 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 20 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 8 released practice activities; reassessment: quick check | probe: 1 variants of its own mistake → 0 named correctly; named for another mistake: 0 | reading skill: test-tag and trace evidence only; a wrong trace prediction is mostly unidentified (L2) | partially |
| 1.3.reuse-helpers | diagnostic criteria on 4 activities; trace divergence; test tags on 7 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 20 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 12 released practice activities; reassessment: quick check | probe: no operator for this sub-skill; named for another mistake: 0 | — | fully |
| 1.4.store-return | compiler/runtime: W_UNUSED_RETURN; diagnostic criteria on 3 activities; test tags on 5 activities; items: 1 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 18 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 6 released practice activities; reassessment: quick check | probe: 1 variants of its own mistake → 0 named correctly; named for another mistake: 1 | — | fully |
| 1.4.return-not-print | diagnostic criteria on 3 activities; trace divergence; test tags on 17 activities; items: 1 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 18 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 13 released practice activities; reassessment: quick check | probe: 179 variants of its own mistake → 59 named correctly; named for another mistake: 0 | — | fully |
| 1.4.all-paths-return | compiler/runtime: W_NO_RETURN, W_NO_RETURN_VALUE; trace divergence; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 18 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 7 released practice activities; reassessment: quick check | probe: 156 variants of its own mistake → 155 named correctly; named for another mistake: 0 | — | fully |
| 1.4.void-result | compiler/runtime: E_VOID_USE, harness:E_VOID_USE; diagnostic criteria on 1 activities; test tags on 3 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 18 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 4 released practice activities; reassessment: quick check | probe: 13 variants of its own mistake → 1 named correctly; named for another mistake: 0 | diagnosed via the opt-in criterion of 1.4-E5 (B6-06) and the harness void-use (B6-07); a void function given a return value in a non-1.4 activity is deliberately not diagnosed | fully |
| 1.5.local-scope | compiler/runtime: E_SCOPE, E_UNDECLARED; diagnostic criteria on 1 activities; test tags on 14 activities; items: 1 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 18 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 11 released practice activities; reassessment: quick check | probe: 3 variants of its own mistake → 2 named correctly; named for another mistake: 11 | — | fully |
| 1.5.init-before-use | compiler/runtime: W_UNINIT_READ; test tags on 11 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 18 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 12 released practice activities; reassessment: quick check | probe: 87 variants of its own mistake → 86 named correctly; named for another mistake: 1 | named before a resulting runtime error since B6-02 | fully |
| 1.5.lifetime | diagnostic criteria on 1 activities; trace divergence; test tags on 6 activities; items: 1 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 18 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 5 released practice activities; reassessment: quick check | probe: 7 variants of its own mistake → 6 named correctly; named for another mistake: 0 | named when a static local of the reference is declared as an ordinary local (trace comparison, B6-15; 1.5-M1 check retagged, B6-16). Misreading when a global or static exists shows only in trace and memory predictions | fully |
| 1.6.base-case | compiler/runtime: E_STACK_OVERFLOW; trace divergence; test tags on 9 activities; items: 2 diagnostic, 0 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; no dependent objective: no cross-module cycle | pool 7 released practice activities; reassessment: own objective | probe: 45 variants of its own mistake → 4 named correctly; named for another mistake: 2 | a missing base case that shows up as a bounds or division-by-zero error is named as that error, or unidentified (1.6-H1/H2/H3); stack overflow names base-case even when the call does not shrink (L3) | fully |
| 1.6.smaller-call | trace divergence; test tags on 7 activities; items: 1 diagnostic, 0 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; no dependent objective: no cross-module cycle | pool 5 released practice activities; reassessment: own objective | probe: 5 variants of its own mistake → 0 named correctly; named for another mistake: 0 | not separated from base-case when both end in stack overflow (L3); divergence can name it only when the run ends normally | fully |
| 1.6.uses-recursion | diagnostic criteria on 4 activities; test tags on 5 activities; items: 0 diagnostic, 0 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; no dependent objective: no cross-module cycle | pool 5 released practice activities; reassessment: own objective | probe: no operator for this sub-skill; named for another mistake: 0 | evidence from the recursion criterion and tests; no probe operator | fully |
| 3.1.address-of | compiler/runtime: E_ARG_NOT_ADDRESS, E_SCANF_NOT_ADDRESS; diagnostic criteria on 1 activities; test tags on 12 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 14 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 9 released practice activities; reassessment: quick check | probe: 24 variants of its own mistake → 21 named correctly; named for another mistake: 0 | — | fully |
| 3.1.deref-write | compiler/runtime: E_INT_TO_PTR; diagnostic criteria on 2 activities; trace divergence; test tags on 24 activities; items: 1 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 14 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 21 released practice activities; reassessment: quick check | probe: 41 variants of its own mistake → 31 named correctly; named for another mistake: 3 | — | fully |
| 3.1.init-pointer | compiler/runtime: E_UNINIT_PTR; diagnostic criteria on 1 activities; test tags on 3 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 14 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 5 released practice activities; reassessment: quick check | probe: 2 variants of its own mistake → 0 named correctly; named for another mistake: 0 | — | fully |
| 3.1.value-vs-address | compiler/runtime: E_ARG_IS_ADDRESS, E_PTR_TO_INT, E_DEREF_NONPTR, E_PRINTF_TYPE; diagnostic criteria on 1 activities; test tags on 1 activities; items: 1 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 14 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 4 released practice activities; reassessment: quick check | probe: 1 variants of its own mistake → 0 named correctly; named for another mistake: 17 | — | fully |
| 3.2.ptr-arith | diagnostic criteria on 2 activities; trace divergence; test tags on 22 activities; items: 2 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 5 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 18 released practice activities; reassessment: quick check | probe: 2 variants of its own mistake → 1 named correctly; named for another mistake: 0 | — | fully |
| 3.2.bounds | compiler/runtime: E_OUT_OF_BOUNDS; diagnostic criteria on 1 activities; trace divergence; test tags on 10 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 5 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 9 released practice activities; reassessment: quick check | probe: 42 variants of its own mistake → 41 named correctly; named for another mistake: 35 | also named for the consequence of sizeof on an array parameter (2.4.pass-size cannot be told apart at run time, L4) | fully |
| 3.3.alloc-size | compiler/runtime: W_MALLOC_NO_SIZEOF; diagnostic criteria on 2 activities; trace divergence; test tags on 21 activities; items: 2 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 3 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 16 released practice activities; reassessment: quick check | probe: 13 variants of its own mistake → 12 named correctly; named for another mistake: 0 | — | fully |
| 3.3.free-once | compiler/runtime: E_DOUBLE_FREE, E_FREE_INVALID, W_LEAK; diagnostic criteria on 8 activities; trace divergence; test tags on 24 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 3 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 18 released practice activities; reassessment: quick check | probe: 10 variants of its own mistake → 8 named correctly; named for another mistake: 1 | — | fully |
| 3.3.no-use-after-free | compiler/runtime: E_USE_AFTER_FREE; test tags on 9 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 3 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 7 released practice activities; reassessment: quick check | probe: 2 variants of its own mistake → 0 named correctly; named for another mistake: 0 | — | fully |
| 3.4.ptr-levels | compiler/runtime: E_PTR_LEVEL; trace divergence; test tags on 9 activities; items: 1 diagnostic, 0 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; no dependent objective: no cross-module cycle | pool 7 released practice activities; reassessment: own objective | probe: 2 variants of its own mistake → 2 named correctly; named for another mistake: 6 | 6 probe variants dropping a * in a 3.4 activity were named ptr-levels: a legitimate reading of the same slip | fully |
| 3.4.change-callers-pointer | compiler/runtime: harness:E_PTR_LEVEL, harness:E_ARG_IS_ADDRESS (3.4); diagnostic criteria on 2 activities; trace divergence; test tags on 3 activities; items: 1 diagnostic, 0 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; no dependent objective: no cross-module cycle | pool 5 released practice activities; reassessment: own objective | probe: 8 variants of its own mistake → 8 named correctly; named for another mistake: 3 | — | fully |
| 3.5.null-guard | compiler/runtime: E_NULL_DEREF; test tags on 5 activities; items: 1 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 1 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 4 released practice activities; reassessment: quick check | probe: 5 variants of its own mistake → 2 named correctly; named for another mistake: 2 | removing a NULL guard is diagnosed only when a test passes NULL (2 of 4 variants) | fully |
| 3.5.no-dangling | compiler/runtime: E_DANGLING, W_RETURN_LOCAL_ADDR; test tags on 3 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 1 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 5 released practice activities; reassessment: quick check | probe: no operator for this sub-skill; named for another mistake: 0 | — | fully |
| 3.5.read-fault | test tags on 7 activities; items: 1 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 1 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 6 released practice activities; reassessment: quick check | probe: 2 variants of its own mistake → 0 named correctly; named for another mistake: 0 | reading skill (locating a fault from the error and the memory diagram): test-tag and trace evidence only | partially |
| 2.1.copy-semantics | compiler/runtime: harness:E_ARG_IS_ADDRESS, harness:E_ARG_IS_ADDRESS; diagnostic criteria on 1 activities; trace divergence; test tags on 4 activities; items: 2 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 7 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 7 released practice activities; reassessment: quick check | probe: 3 variants of its own mistake → 0 named correctly; named for another mistake: 0 | — | fully |
| 2.1.return-new-value | test tags on 10 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 7 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 8 released practice activities; reassessment: quick check | probe: 3 variants of its own mistake → 0 named correctly; named for another mistake: 0 | test-tag evidence only. Its mistake (changing the copy and returning nothing new) makes every test fail, and since B6-14 that alone names no tag; no compiler code or criterion separates it from other wrong results | partially |
| 2.1.value-or-address | compiler/runtime: harness:E_ARG_NOT_ADDRESS; diagnostic criteria on 2 activities; test tags on 7 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 7 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 14 released practice activities; reassessment: quick check | probe: no operator for this sub-skill; named for another mistake: 0 | — | fully |
| 2.2.pass-address | diagnostic criteria on 5 activities; test tags on 21 activities; items: 2 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 5 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 16 released practice activities; reassessment: quick check | probe: 1 variants of its own mistake → 0 named correctly; named for another mistake: 0 | — | fully |
| 2.2.write-through-param | trace divergence; test tags on 16 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 5 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 14 released practice activities; reassessment: quick check | probe: 1 variants of its own mistake → 0 named correctly; named for another mistake: 2 | — | fully |
| 2.2.pointer-and-return | test tags on 9 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 5 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 6 released practice activities; reassessment: quick check | probe: 1 variants of its own mistake → 0 named correctly; named for another mistake: 0 | integration skill: test-tag evidence only; a wrong combination fails tests whose other tags (pass-address, write-through-param) are named when their own evidence exists | partially |
| 2.3.const-readonly | compiler/runtime: W_DISCARD_CONST; test tags on 9 activities; items: 1 diagnostic, 0 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; no dependent objective: no cross-module cycle | pool 7 released practice activities; reassessment: own objective | probe: 1 variants of its own mistake → 1 named correctly; named for another mistake: 0 | — | fully |
| 2.3.no-write-const | compiler/runtime: E_CONST_ASSIGN; diagnostic criteria on 6 activities; test tags on 7 activities; items: 1 diagnostic, 0 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; no dependent objective: no cross-module cycle | pool 5 released practice activities; reassessment: own objective | probe: no operator for this sub-skill; named for another mistake: 0 | — | fully |
| 2.4.pass-size | diagnostic criteria on 2 activities; test tags on 5 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 1 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 6 released practice activities; reassessment: quick check | probe: 45 variants of its own mistake → 0 named correctly; named for another mistake: 0 | sizeof on an array parameter shows up as 3.2.bounds or an undeclared name (L4) | fully |
| 2.4.string-terminator | compiler/runtime: E_NO_TERMINATOR, E_STR_LITERAL; test tags on 5 activities; items: 1 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 1 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 4 released practice activities; reassessment: quick check | probe: 4 variants of its own mistake → 0 named correctly; named for another mistake: 0 | dropping the terminator write was unidentified in all 4 probe variants (output differs, no specific signal) | fully |
| 2.4.array-is-pointer | trace divergence; test tags on 5 activities; items: 1 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 1 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 5 released practice activities; reassessment: quick check | probe: 2 variants of its own mistake → 2 named correctly; named for another mistake: 1 | — | fully |
| 2.5.struct-pointer | compiler/runtime: harness:E_TYPE, harness:E_ARG_IS_ADDRESS (2.5); trace divergence; test tags on 8 activities; items: 2 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 1 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 4 released practice activities; reassessment: quick check | probe: 1 variants of its own mistake → 0 named correctly; named for another mistake: 0 | — | fully |
| 2.5.arrow-dot | compiler/runtime: E_ARROW, E_DOT; trace divergence; test tags on 6 activities; items: 0 diagnostic, 1 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; prerequisite of 1 objective(s): a cross-module cycle (quick check → practice round → unseen check → resume) when diagnosed in a dependent objective | pool 7 released practice activities; reassessment: quick check | probe: 18 variants of its own mistake → 17 named correctly; named for another mistake: 1 | — | fully |
| 2.6.pass-function | compiler/runtime: E_FNPTR_CALLED; diagnostic criteria on 4 activities; test tags on 9 activities; items: 1 diagnostic, 0 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; no dependent objective: no cross-module cycle | pool 7 released practice activities; reassessment: own objective | probe: 1 variants of its own mistake → 0 named correctly; named for another mistake: 0 | — | fully |
| 2.6.call-callback | trace divergence; test tags on 9 activities; items: 1 diagnostic, 0 quick check | own objective: targeted feedback, frequent-error tracking, R6 explanation at the 2nd occurrence, weak-skill activity selection; no dependent objective: no cross-module cycle | pool 7 released practice activities; reassessment: own objective | probe: 1 variants of its own mistake → 0 named correctly; named for another mistake: 0 | — | fully |

## 4. Probe results per mistake operator

"Named as expected" for `syntax-typo` means unidentified, which is correct: a slip is not a concept weakness.

| Operator (mistake) | Expected sub-skill | Variants | Named as expected | Unidentified | Other sub-skill | Still passes |
|---|---|---|---|---|---|---|
| wrong-prediction | the activity skill | 23 | 7 | 16 | 0 | 0 |
| swapped-lines | 1.3.call-order | 12 | 12 | 0 | 0 | 0 |
| drop-address-of | 3.1.address-of | 22 | 21 | 1 | 0 | 0 |
| print-not-return | 1.4.return-not-print | 178 | 59 | 98 | 21 | 0 |
| drop-last-return | 1.4.all-paths-return | 178 | 155 | 0 | 1 | 22 |
| no-base-case | 1.6.base-case | 45 | 4 | 29 | 10 | 2 |
| syntax-typo | (none) | 45 | 45 | 0 | 0 | 0 |
| ignore-param (new, B6-15) | 1.2.use-params | 26 | 10 | 15 | 0 | 1 |
| void-for-value | 1.4.void-result | 45 | 1 | 9 | 2 | 33 |
| int-division | 1.2.numeric-types | 1 | 0 | 0 | 0 | 1 |
| call-not-smaller | 1.6.smaller-call | 3 | 0 | 1 | 2 | 0 |
| loop-no-progress | 1.2.loop-progress | 73 | 69 | 0 | 4 | 0 |
| uninitialized | 1.5.init-before-use | 93 | 86 | 0 | 0 | 7 |
| sizeof-param | 2.4.pass-size | 47 | 0 | 4 | 41 | 2 |
| drop-terminator | 2.4.string-terminator | 4 | 0 | 4 | 0 | 0 |
| wrong-memory-cell | 1.5.local-scope | 6 | 4 | 2 | 0 | 0 |
| drop-static (new, B6-15) | 1.5.lifetime | 6 | 6 | 0 | 0 | 0 |
| off-by-one-bound | 3.2.bounds | 43 | 41 | 0 | 0 | 2 |
| drop-deref-write | 3.1.deref-write | 39 | 31 | 0 | 8 | 0 |
| drop-free | 3.3.free-once | 8 | 8 | 0 | 0 | 0 |
| malloc-bytes | 3.3.alloc-size | 12 | 12 | 0 | 0 | 0 |
| drop-pointer-level | 3.4.change-callers-pointer | 8 | 8 | 0 | 0 | 0 |
| drop-null-guard | 3.5.null-guard | 4 | 2 | 2 | 0 | 0 |
| arrow-to-dot | 2.5.arrow-dot | 16 | 16 | 0 | 0 | 0 |

Reading the operator results:
- **print-not-return:** "other" is mostly correct for the activity at hand. On activities that return a pointer, printing
  the pointer with `%d` is value-vs-address. On 2.1 activities, the 2.1 test tag "returns the new value" is the activity's
  own reading. "Unidentified" means the variant failed every test of a multi-tag activity with no discriminating signal.
- **void-for-value:** most variants still pass; activities outside 1.4 accept an extra return value by design. The 9
  unidentified variants are discussed in §6.
- **sizeof-param** is a weak operator. It often produces an undeclared name; where it runs, the consequence is a bounds
  error (L4).
- **Not comparable with the pre-fix baseline:** the first probe run used a broken `loop-no-progress` operator (it
  produced a syntax error). It was corrected before the comparison runs, so its "before" counts are not comparable.

## 5. Defects found by the probe and fixed (details in PHASE6_BUG_FIXES.md)

| ID | Defect | Effect (probe, before → after) |
|---|---|---|
| B6-01 | A submission that does not compile was diagnosed from its unevaluated criteria | syntax-typo: 34 → 45 of 45 correctly unidentified |
| B6-02 | An uninitialized read that caused a bounds error was diagnosed as the bounds error | uninitialized: 28 → 86 named 1.5.init-before-use |
| B6-03 | A `double` printed with `%d` was diagnosed as value-vs-address | 10 false value-vs-address diagnoses removed |
| B6-04 | The all-tests-failed test-tag diagnosis claimed "the other checks of your code did" pass | wording only; the rule kept (L1) |
| B6-05 | `malloc(n + 1)` for a `char` buffer warned "no sizeof" and was diagnosed 3.3.alloc-size | spurious alloc-size removed; `int` buffers still warn |
| B6-06 | 1.4-E5 (substitute for 1.4-E3) could not diagnose 1.4.void-result: tests pass either way | value-returning `showScore` → 1.4.void-result via its signature criterion (opt-in `D()`, one criterion) |
| B6-07 | Using a void function's result inside the tests (`E_VOID_USE`) had no pattern | the 1.4-E2 void starter → 1.4.void-result |
| B6-14 | When every test failed, the shared test tag was named with no other evidence (L1) | test signal 50 → 9 (then 10 with B6-15); other mistakes named as the partially supported sub-skills 11 → 0; scenario E unchanged |
| B6-15 | A static local made ordinary, and a parameter never used, were not named | drop-static: 6 of 6 → 1.5.lifetime; ignore-param: 10 of 26 → 1.2.use-params, 0 named as something else |
| B6-16 | 1.5-M1's "use a static local" check was tagged 1.5.local-scope | now 1.5.lifetime (content 2026.12.4) |

Rubric criteria remain non-diagnostic by default. Only one criterion was opted in (1.4-E5 signature), because there,
failing it while every test passes can only mean the void/value decision of 1.4.void-result.

## 6. Remaining limitations (not fixed; reported)

- **L1, all-tests-failed tag rule: resolved (B6-14, the project owner's decision).**
  - Before: when every test of an activity failed, the failed tests' shared tag was named, so an unrelated slip on a
    single-tag activity was attributed to its sub-skill (for example 11 variants to 1.1.prototype).
  - Now: in that case the tag is named only if a failed diagnostic criterion carries the same sub-skill, or the trace
    comparison names it. Otherwise the submission is unidentified, with the factual explanation that no test passed.
  - When at least one test passes, the single-tag rule is unchanged. Scenario E (PROGRESS.md, `tests/scenarios.test.ts`)
    passes unchanged.
  - The established case in `tests/diagnosis.test.ts` ("the activity's single tag on every failed test is evidence")
    was deliberately replaced by its B6-14 counterpart, because that rule is exactly what the owner's decision changed.
- **L2, trace predictions:** a wrong first line of a trace prediction is unidentified in 16 of 23 variants. Prediction
  criteria are non-diagnostic, and the wrong line is not evidence of one sub-skill.
- **L3, recursion consequences:**
  - A missing base case that appears as a bounds or division-by-zero error is named as that error (1.6-H2, 1.6-H3) or
    left unidentified (1.6-H1).
  - A stack overflow always names 1.6.base-case, so 1.6.smaller-call is not separated from it.
  - Fixing this would need a recursion-depth heuristic, which was not added (risk of false diagnoses).
- **L4, 2.4.pass-size:** `sizeof` on an array parameter is not diagnosable at run time; it appears as 3.2.bounds.
- **L5, 2.4.string-terminator:** omitting the terminator write was unidentified in all 4 probe variants.
- **Not diagnosed by design:** a `void` function given an `int` return in a pointer or parameter activity (9 variants,
  for example 2.7-E2 and 3.4-E3). Naming 1.4.void-result there would open a Functions-module cycle on weak evidence, so
  it stays unidentified ("Avoid falsely diagnosing weaknesses").
- **Five partially supported sub-skills (honest classification, not relabelled):**
  - **1.1.declaration-parts** (telling a prototype, a definition and a call apart) and **1.3.nested-calls** (evaluating
    nested calls from the inside out) are reading skills, assessed by trace predictions and quick checks. A wrong
    prediction is not evidence of one sub-skill (L2).
  - **3.5.read-fault** (locating a fault from the error and the memory diagram) is a reading skill too. The fault
    itself is diagnosed under the skill that caused it (null-guard, no-dangling, bounds).
  - **2.1.return-new-value**: the mistake makes every test fail, and no compiler code or criterion separates it from
    any other wrong result. Since B6-14 that alone names nothing.
  - **2.2.pointer-and-return** is an integration skill. Its failures are named under pass-address or
    write-through-param when their own evidence exists.
  - Each still has tagged tests, a pool of at least 4 and a quick-check reassessment, so the adaptive engine practises
    and reassesses it. Only the automatic identification is weaker. Adding criteria or items for them would be new
    content, which this phase does not add.
  - The `ignore-param` operator leaves 15 of 26 variants unidentified:
    - 7 are whole-program activities, where the first wrong step is in `main`;
    - 5 changed a given helper, which a student does not edit (a probe artefact);
    - in 3 the first wrong value appears in a different function from the one that ignores its parameter.

## 7. Regression tests

- `tests/phase6-diagnostics.test.ts`: 33 tests:
  - B6-01 to B6-07;
  - B6-11 (an untagged, non-diagnostic criterion is reported without a sub-skill);
  - B6-14 (all tests failed);
  - B6-15 and B6-16 (lifetime and use-params, with the negative cases and a reinforcement cycle for 1.2.use-params).
- `tests/phase6-learners.test.ts`: learners A–F, including the returning weakness (E) and the exhausted pool (F).
- The runtime counterparts on the isolated stack are in PHASE6_TEST_RESULTS.md: the compile-failure diagnosis stamped
  engine-2026.12.6 (rerun on engine-2026.12.7 in the Phase 6 completion), and the 1.4-E5 diagnosis in the Phase 5 suite
  rerun.
