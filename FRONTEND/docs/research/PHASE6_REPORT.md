# CForge Phase 6: system validation, defect correction and technical readiness

- **Branch:** VERONA_BRANCH. Working copy only: **no commit, no push.**
- **Date:** 4 December 2026. Updated the same day for the **Phase 6 completion** (B6-12 to B6-20, GCC comparison,
  diagnostic coverage completion, researcher guide, cross-device and audio procedures).
- **Documents:** the Proposal, SRS, SDD and RRL were read and not edited.
- **Databases:**
  - The designated research database was **not touched**.
  - All database work ran on an isolated local PostgreSQL 17 cluster carrying the test marker.
  - The Supabase test project **does not exist yet** (part 17).
- **Participants:** none. Synthetic accounts only (`@cforge-synthetic.test`).

Companion documents in `FRONTEND/docs/research/`:
- PHASE6_TRACEABILITY_MATRIX.md;
- PHASE6_DIAGNOSTIC_COVERAGE.md;
- PHASE6_TEST_RESULTS.md;
- PHASE6_BUG_FIXES.md;
- PHASE6_RESEARCH_READINESS.md;
- PHASE6_GCC_COMPARISON.md;
- FORMAL_RESEARCHER_GUIDE.md;
- MANUAL_AUDIO_CHECK.md;
- `BACKEND/CROSS-DEVICE-LAN-TEST.md` (with `BACKEND/Start-CForge-LanTest.ps1`);
- ACADEMIC_CORRECTIONS_PHASES_1-6.md;
- the evidence folder `phase6-evidence/`.

**This report makes no claim that CForge improves students' programming skills.**

---

## 1. Initial system baseline

The expected Phase 5 baseline was confirmed by the content validator and the served catalogue:
- content 2026.12.3; engine-2026.12.5; release `initial-207-hard-selected-1-substituted-1`;
- 3 modules, 23 submodules, 48 sub-skills;
- 207 activities: 161 practice and 46 ICV;
- 15 integrated challenges;
- 528 criteria, on 207 of 207 activities;
- 48 of 48 pools with at least 4 activities;
- 16 indicators; CAR 70%; operational CAR scope 23 objectives, research scope 18;
- distribution 72/63/72 by module and 69/69/69 by difficulty; every submodule 3E/3M/1Hp/2Hv.

Discrepancies recorded before work began:
1. `BACKEND/Start-Frontend.ps1` served a pinned older revision. That revision was from before formal assessment.
2. The known 1.4-E5 → 1.4.void-result diagnosis gap.
3. The Phase 5 runtime suite failed intermittently; the root cause was found later (B6-08).

## 2. Final system baseline

Unchanged:
- the release id and every activity, objective and sub-skill;
- every count and distribution in part 1 (validator; runtime catalogue checks 1–6);
- thresholds `thresholds-2026.12-provisional-2`;
- model `pdm-appendixB-2026.12-1`.

Changed (part 24):
- **engine-2026.12.7**: diagnosis corrections, and printf output matching GCC;
- **content 2026.12.4**: one criterion retagged (B6-16).

The frontend and the grading service run the same engine (sync: 47 files) and serve the same released set (catalogue
check 5). The backend and grading service were rebuilt and restarted with the final code before the last runtime runs.

## 3. Requirements traceability results

All 275 SRS requirements are in PHASE6_TRACEABILITY_MATRIX.md, each with:
- implementation location;
- test case;
- expected and actual result;
- evidence;
- status;
- remaining limitation.

| Status | Count |
|---|---|
| Runtime-validated | 121 |
| Technically validated | 132 |
| Partially validated | 9 |
| Requires instructor or researcher review | 9 |
| Blocked | 3 |
| Implemented | 1 |

The completion moved FR-IC (challenges, now driven at runtime), FR-RM-12 (the student-facing recommendation) and others
up. NFR-REL-08 stays partially validated: the interpreter agrees with GCC, but the visualizer traces have no
independent oracle.

No requirement is marked Failed. "Runtime-validated" means on the isolated local stack, not on Supabase. These statuses
are my assessment, not instructor or researcher approval.

## 4. Authentication validation results

Runtime: 63 of 63 checks passed (`auth-results.txt`, rerun on engine-2026.12.7 after B6-20). End to end: the verify
(10) and account tests passed. They cover the whole lifecycle:
- registration and its validation; duplicates (case-insensitive);
- every protected endpoint refused while unverified;
- verification by a mailed link (B6-12, B6-13). The link verifies the address and **signs nobody in**. A phone that
  opens it shows "Email Verified Successfully!" and the owner's two sentences. Only the browser that registered
  continues to the Dashboard, with its own pending session, by polling. If that session has ended, it shows the sign-in
  page with a note;
- resend cooldown (429); a resend invalidates the earlier link; a used link answers 409;
- the same 401 for a wrong password and an unknown address;
- logout, tampered tokens and expired sessions;
- forgot password: 204 with no enumeration, and a throttle that reveals no account;
- reset: automatic sign-in with a new session, older sessions ended, the link usable once, an expired link (410) changes
  nothing.

**Pending manual validation: delivery to a real mailbox and the cross-device phone test.** Mail went to a local SMTP
sink. Setting `email_verified` directly in the isolated database was used only to prepare synthetic accounts for the
other drivers. It is not counted as an email test. The project owner performs the real test. Procedure:
`BACKEND/CROSS-DEVICE-LAN-TEST.md`.
- **Setup:** private Wi-Fi only, with the TEST database.
- **Launcher:** `Start-CForge-LanTest.ps1` refuses public networks, non-private addresses, an unmarked database and the
  `.env` database. Plain http links to a private address are allowed only through its test-only switch (B6-20).
- **Cases:** C1–C12 cover the phone confirmation, the phone not signed in, automatic PC continuation, used, invalid,
  replaced and expired links, an expired registration session, sign-out, a hidden tab, and a temporary connection
  failure.
- **Password reset with a real mailbox:** run the same way. Sign out, choose "Forgot password", open the reset link,
  and check that the old password and the reused link are refused.

## 5. Activity catalogue validation results

Runtime: 16 of 16 checks passed (`catalog-results.txt`):
- 207 activities served, distribution 72/63/72, each submodule 3E/3M/1Hp/2Hv (161 practice + 46 ICV);
- 15 challenges served apart from the 207;
- the served set is identical to the frontend's released set.

**Substitutions:** 3.7-E4, 1.4-E5 and 2.4-E5 are released. 3.7-E1, 1.4-E3 and 2.4-E3 are neither served nor graded
(404). An unpublished activity is not served.

**Access for a new student:**
- a reserved ICV task submitted as practice: 403;
- a locked challenge: 403;
- refused submissions write no attempt.

**1.8-E2 and 1.8-E3:** the reference and alternative solutions pass, and the seeded starter fails its intended criterion
(RUBRIC_COVERAGE.md; validator).

**1.8-H1** (Hard Task 3, ICV) has one untagged mandatory criterion: "curve keeps every value it computes". It also has
four untagged supplementary quality criteria, which carry no tag because SO 1.8 may use only related sub-skills.
- **Functional effect of the untagged mandatory criterion:**
  - none on completion: it correctly blocks completion when it is failed;
  - none on CAR, diagnosis, pools or cycles: it is not diagnostic and is an ICV task;
  - the reference passes;
  - the Phase 5 suite gate check "ICV 1.8 passed with the corrected 1.8-H1: Demonstrated" passes.
- **One defect found:** the stored evaluation labelled this and 7 other untagged criteria with their pattern's
  sub-skill. Fixed as B6-11.
- No tag was added.

## 6. Rubric coverage results

- 528 criteria on all 207 activities, regenerated from the content. The validator checks the reference, an alternative
  and the starter for every activity.
- RUBRIC_COVERAGE.md now marks the 69 criteria that are also diagnostic evidence "(diagnostic)". All of them were
  diagnostic before Phase 6 except 1.4-E5's signature criterion (B6-06), the one explicit opt-in.
- SUBSKILL_ALIGNMENT.md regenerated unchanged: no tag changed.
- **Instructor validation of the criteria has not taken place.**

## 7. Diagnostic coverage across all 48 sub-skills

PHASE6_DIAGNOSTIC_COVERAGE.md gives a 48-row table covering:
- the evidence channels;
- trigger conditions;
- reinforcement pools;
- the test result from a mutation probe (937 variants of the released reference solutions, 21 operators: 641
  identified, 226 unidentified, 70 still passing);
- the remaining limitation;
- the classification.

Results:
- **43 sub-skills fully supported, 5 partially supported, 0 unsupported** (was 41 / 7).
- **Fixes from the audit and the completion:**
  - B6-01 to B6-07 fixed false or missing diagnoses, including the known 1.4-E5 gap.
  - B6-14 applied the owner's decision on the all-tests-failed rule (L1): no tag is named without a criterion or the
    trace agreeing.
  - B6-15 and B6-16 gave 1.5.lifetime and 1.2.use-params a specific channel.
- **The five still partial** (1.1.declaration-parts, 1.3.nested-calls, 3.5.read-fault, 2.1.return-new-value,
  2.2.pointer-and-return) are reading or integration skills with no observable code signature. They are practised and
  reassessed. They were not relabelled to inflate coverage.
- Rubric criteria remain non-diagnostic by default. Only one opt-in was added, with its justification recorded.

Remaining limitations:
- **L1:** resolved (B6-14).
- **L2:** trace predictions mostly unidentified.
- **L3:** recursion consequences.
- **L4:** pass-size shows up as bounds.
- **L5:** an omitted terminator is unidentified.

## 8. Adaptive and progressive learning results

`tests/phase6-learners.test.ts` (8 tests) drives Learners A to F through the real engine:
- **A (strong):** progresses to verification and Demonstrated.
- **B (one weak sub-skill):** one cycle on 3.1.address-of, then resumes; RTA 1/1.
- **C (several weak sub-skills):** the cycle follows the established order, and a later NOT_STORED supersedes it with
  1.4.store-return.
- **D (practice success, failed verification):** three failed 1.1-H1 submissions close the attempt; no Demonstrated.
- **E (returning weakness on 2.2-M3):** first a watch, then a quick check on the repeat.
- **F (exhausted pool):** RTA Not available with the reason; not stuck.

**Persistence:** a refresh, logout and login, and a rebuild from the event log give an identical model; a reset gives a
fresh one.

Interrupted activities, temporary network failure and an application restart are covered by:
- e2e connectivity, remediation and visit-records;
- the runtime restart of the stack: the Phase 5 suite passed on the restarted stack.

The Functions → Pointers → Parameter Passing sequence and the prerequisite gates are covered by unit tests (adaptive,
phase2) and e2e (new-student, scenarios). No threshold was changed.

## 9. Reinforcement and RTA validation results

Runtime: the Phase 5 scenario suite passed 32 of 32 checks, three times, the third on the restarted stack with the final
engine. It covers:
- diagnosis to quick check, practice round and an unseen check;
- the interrupted activity, reserved tasks and challenges excluded;
- failed and successful eligible checks recorded;
- the exhausted pool (Not available, with the reason);
- the return to the challenge.

The RTA formula is unchanged. Recomputed from the extraction: 3 eligible checks completed independently (RTA 100 for
those students) and 3 exhausted (Not available). This matches the expected values (RECOMPUTATION.md, "Phase 6 run").

## 10. Grading and CAR validation results

- Server-side grading: hidden tests and solutions are never served (auth #52; the bundle check finds no answer line
  among 452).
- Compile success alone is not completion, and a compile failure is not concept evidence (B6-01).
- CAR pools criteria across submissions. Missing criterion evidence is "not decided", never 0 or 100 (car-gate tests).
- Criterion-level results carry only authored tags (B6-11).
- The grading-service hand-calculation tests pass (46 of 46).

## 11. Mastery and verification results

The CAR 70% gate is unchanged. Unit tests (car-gate, verification-rule) cover:
- CAR above, at and below 70%;
- missing and partially missing evidence;
- evidence supplied later;
- tests passed but accuracy too low;
- practice without verification;
- a failed then deferred verification;
- three submissions using up a task;
- help invalidating a verification try;
- seen tasks not counting.

The runtime Phase 5 suite covers:
- ICV 1.4 with CAR 100: Demonstrated;
- ICV 1.2 with CAR 60: not passed, stays Applying;
- ICV 1.8 with the corrected 1.8-H1: Demonstrated.

Early access to a reserved task is refused (catalogue check 11).

**Hard Task 1:** one rule-based Level 1 hint; AI never called; Level 2 and the tutor refused. The hint stays available
even when the AI limit is reached (B6-09).

**Hard Tasks 2 and 3:** no hint, no AI, no tutor (live AI runs).

## 12. Integrated Programming Challenge results

- All 15 challenges are served apart from the 207, and their ids match the frontend content.
- Locked challenges are refused (R10).
- Challenge attempts never change objective status or the 207-based counts.

Unit tests (challenges, 5) cover:
- a failure traced to the combined skill;
- the quick check on the repeat;
- a slip offering another challenge of the same category;
- reinforcement of the confirmed objective.

E2e tests cover locked categories.

**Runtime (Phase 6 completion §10): 23 of 23 checks** (`ipc-results.txt`, engine-2026.12.7):
- a challenge is refused before its objectives are at Applying Independently, leaving no record;
- on a challenge: only the predefined Level 1 hint, no AI, no tutor answer;
- an incorrect attempt is graded and not passed;
- the correct one is graded server-side and persisted;
- repeats and network retries do not inflate completion, and the 207-based counts, objective statuses and SCR are
  unchanged;
- a solution that never changes the caller's value is traced to 2.2.write-through-param, and the returning weakness
  opens a reinforcement cycle with the challenge saved.

Content validity of the challenges needs instructor review.

## 13. Actual AI integration results

The real Gemini model was called through the backend. The key stayed in the ignored `.env` and was never printed.

**Valid key: 9 of 9 checks, in each of two runs.**
- Every refusal was correct: Hard Level 2, the Hard tutor, ICV hint and tutor, free-text questions. On Hard Task 1 the
  Level 1 hint comes from the rules, and Gemini is not called (`not_called / hard_activity`).
- One metadata record per answered request; the table has no text columns, and no question text or answer transcript
  is stored.
- Run 1: 18 calls, 13 accepted, 5 without a usable answer from the provider (curated fallback shown). One accepted
  Level 2 answer said where to put the fix ("…providing a prototype for your function at the top of your file").
- Run 2, after B6-18: 18 calls, 12 accepted, 4 without a usable answer, 2 `rejected:placement`, replaced by the
  curated fallback. These are live filter rejections.

**Invalid key: 10 of 10 checks.** Every allowed request fell back to the rule-based text, recorded with
`fallback = true`. The student always received guidance.

**Defects fixed:**
- **B6-09:** the AI rate limit had refused the rule-based Hard Task 1 hint.
- **B6-18:** Level 2 answers that prescribed where to make the change. The instruction now forbids this, and a
  placement filter refuses such answers.

**Open:** the filter is a pattern list and cannot prove that no answer leaks a fix. Instructor review of sample answers
remains.

## 14. Visualizer and voice-over results

E2e tests (animations, pointer-arrows, visualizer-lock, voiceover; 12 tests) cover:
- values, calls, returns and pointers animating;
- arrows for pointer arithmetic, the heap, a linked list and pointer parameters;
- a dangling pointer drawn dashed;
- the execution marker following the highlighted line;
- reduced motion.

Voice-over:
- speaks only after Play, never on Run;
- each step is read to the end before advancing;
- Pause and Play continue the same sentence;
- Medium narration is one or two sentences of at most 30 words;
- a speech failure stops on the step, says so, and Play retries;
- the written explanation stays.

Interpreter unit tests cover the constructs in the brief. Unsupported constructs are refused at compile time rather
than shown incorrectly (FR-EXE-03).

**Not done: real audio.** The e2e tests use instrumented speech, which is not audio verification.

**Manual procedure for real audio:** `MANUAL_AUDIO_CHECK.md` (Phase 6 completion §8). It lists listening checks on
Functions (1.3-E1, 1.6-E1), Pointers (3.1-E2, 3.3-E1, 3.5-E1) and Parameter Passing (2.1-E2, 2.2-E3, 2.1-M3 Medium),
pause/resume and failure handling, and a screen-recording measure for NFR-PERF-05 (at least 38 of 40 steps within
500 ms, no overlap). Status: pending manual validation.

## 15. Engagement and laboratory recording results

Runtime: 16 of 16 checks passed (`engagement-results.txt`). The server:
- refuses every server-only event type;
- refuses extra fields, non-UUID visit ids, and more than 100 events in a request;
- stores a visit once, even when sent three times, including a recovered copy;
- stores the same visit id separately per student;
- records `lab_run` and de-duplicates `lab_left`;
- refuses an unknown lab module.

Engagement and lab records change no status and are not attempts.

## 16. Formal assessment validation results

Runtime: 61 of 61 checks passed, with fixture forms on the isolated database only (`formal-results.txt`).
- Sessions only inside the authorized window.
- Every learning endpoint refused during the session.
- Tasks served without hints, solutions or hidden tests; only compiler and runtime messages shown.
- A repeated request is stored once.
- Server-side grading with the form version stored.
- No restart after finishing.
- The learner model is unchanged; a second session is refused.
- A reset leaves formal and AI records unchanged; append-only triggers on both.

`formal_assessment.sql` was **not** applied to the designated database. The real Forms A and B do not exist yet.

## 17. Supabase test project validation results

**Blocked: the project has not been created** (still so at the Phase 6 completion). Creating it needs the owner's Supabase account and approval for a new
hosted database. Exact steps are in TEST_DATABASE.md §6. All the database-dependent checks ran on the isolated local
PostgreSQL 17 cluster instead, set up with the same migrations in the same order. Under the completion criteria, this is
an **outstanding blocker** for technical completion.

## 18. Database integrity results

`DatabaseIntegrityTest`: 13 of 13 passed on the isolated cluster. It refuses a database without the marker, so it
cannot run against the designated one. Append-only triggers, the unique session constraint and reset preservation were
also exercised at runtime (part 16).

## 19. Research extraction and recomputation results

- The extraction ran in a read-only transaction: 9 result sets for 8 queries, because query 5 has two (now documented).
- No email, password hash or token was exported.
- The formal records are present, and the test student is listed as synthetic.

**Recomputation:**
- Research run: 0 students, 32 synthetic accounts excluded.
- Test-only inclusion, using an empty list with its hash logged: 32 students and 1,985 rows, 685 of them "Not
  available", each with a reason.
- Both runs were identical on a second fold.

The script and the indicator definitions are unchanged.

## 20. Security and privacy findings

Confirmed at runtime:
- token-scoped data: no cross-student reads;
- server-only events, client results ignored;
- no solutions or hidden tests served;
- student C code has no file, shell, environment or network access, and its loop, memory, output and recursion limits
  hold;
- formal mode enforced on the server;
- AI records hold metadata only, with no student code or values sent (fixed questions; categorised narration);
- extraction minimises data;
- the API key never left the backend process.

Not testable locally:
- HTTPS (FR-SEC-02);
- RA 10173 compliance as a whole, which is a legal review.

No security restriction was weakened.

## 21. Performance and usability findings

The SRS defines no targets for NFR-PERF-01, 03, 04 and 07, or for NFR-REL-09, so none were invented. Measured on the
local stack with one client (`performance-measured.txt`):

| Request | Median | Max |
|---|---|---|
| Login (BCrypt cost 12) | 252 ms | 254 ms |
| Catalogue | 9 ms | 12 ms |
| Server grading of a submission | 9 ms | 11 ms |
| Event log | 3 ms | 4 ms |

Client-side computation (`performance-client.txt`, Node, no rendering): learner model from 29 events, median 0.8 ms;
visualizer trace recording 0.2–1.6 ms; grading all tests of an activity 0.3–4.9 ms. Backend start is about 2.4–2.9 s on
this laptop. HTTPS was not measured, because there is no deployment.

Defined limits verified (NFR-PERF-02): 200,000 steps, a 256 KiB heap, an output cap and a stack limit.
NFR-PERF-08 (identical recomputation) passed.

Failure scenarios:
- **AI unavailable:** rule-based fallback.
- **Grading service unavailable or network lost:** the submission is queued with a notice and sent once, later (e2e
  connectivity).
- **Speech failure:** stops with a notice.
- **Invalid or expired auth:** 401 and back to sign-in.

**Database down:** not exercised in Phase 6. By design, progress is granted only from stored events, so a database failure cannot grant mastery; the error shown in that case was not checked.

**Not tested:** load (not on shared services, per the brief); browser compatibility beyond Chromium; keyboard
accessibility audit.

## 22. Identified and corrected defects

The full ten-step record is in PHASE6_BUG_FIXES.md.

| ID | Area | Defect | Severity |
|---|---|---|---|
| B6-01 | grading | compile failure diagnosed as a concept weakness | high (false diagnosis, could start a cycle) |
| B6-02 | diagnosis | consequence named instead of the uninitialized-read cause | medium |
| B6-03 | interpreter | printf format slips diagnosed as value-vs-address | medium |
| B6-04 | diagnosis | explanation claimed other checks passed | low |
| B6-05 | interpreter | false "malloc without sizeof" for one-byte elements | medium |
| B6-06 | rubric | 1.4-E5 could not diagnose 1.4.void-result (known gap) | high (reinforcement never started) |
| B6-07 | misconceptions | void-use in tests had no pattern | medium |
| B6-08 | backend | `.000` ms timestamps sorted out of order | high (rare non-deterministic adaptation) |
| B6-09 | backend | AI limit refused the rule-based Hard Task 1 hint | medium |
| B6-10 | launcher | frontend launcher served an old revision | medium |
| B6-11 | grading | untagged criteria labelled with a sub-skill in stored results | low (data labelling only) |
| B6-12 | backend | the verification link signed in whichever device opened it | high (security: an unrelated device was authenticated) |
| B6-13 | frontend | the registering browser had to continue without a session from the link | high (required flow) |
| B6-14 | diagnosis | all tests failed: the tag was named without corroboration (L1, owner's decision) | medium (over-attribution) |
| B6-15 | diagnosis | a static local made ordinary, and an unused parameter, were not named | medium (partial sub-skills) |
| B6-16 | content | 1.5-M1 static-local criterion tagged local-scope | low |
| B6-17 | SQL | voiding a wrong or completed formal session reported nothing | medium (researcher error unnoticed) |
| B6-18 | AI | Level 2 answers said where to put the fix | medium (assistance policy) |
| B6-19 | interpreter | printf flags, %e, %g, %u differed from GCC | low (no released output affected) |
| B6-20 | backend | mailed links could not point to a private Wi-Fi address for the manual phone test | low (test enablement; off by default) |

## 23. Modified files (Phase 6)

**Frontend code:**
- `src/engine/grading/evaluate.ts`, `diagnose.ts`;
- `src/engine/c/interpreter.ts`;
- `src/content/misconceptions.ts`, `rubric.ts`;
- `src/adaptive/versions.ts`;
- `scripts/validate.ts`.

**New frontend scripts and tests:**
- `scripts/diagnostic-coverage.ts`, `scripts/diagnostic-matrix.ts`;
- `tests/phase6-diagnostics.test.ts` (18 tests), `tests/phase6-learners.test.ts` (8 tests).

**Grading service:** the synced copies of the shared engine files.

**Backend:**
- new: `api/Times.java`, `test/.../api/TimesTest.java`;
- changed: `progress/LearningService.java`, `test/.../progress/AssistanceIsolationTest.java`.

**Launcher:** `BACKEND/Start-Frontend.ps1`.

**Phase 6 completion:**
- **Frontend:**
  - `src/engine/grading/diagnose.ts`, `criteria.ts`, `divergence.ts`;
  - `src/engine/c/interpreter.ts`;
  - `src/content/bank/functions.ts`, `src/content/version.ts`;
  - `src/adaptive/versions.ts`, `fold.ts`, `queries.ts`;
  - `src/state/store.ts`, `verifyWatch.ts`, `src/pages/Verify.tsx`;
  - scripts `diagnostic-coverage.ts`, `diagnostic-matrix.ts`, new `gcc-compare.ts` and `gcc-programs/` (14);
  - tests `phase6-diagnostics` (33), new `phase6-gcc-printf` (5), `rules-r4-r12-r14`, `diagnosis`, `api-verification`,
    e2e `verify.spec`.
- **Backend:**
  - `auth/AuthService.java`, `auth/VerificationService.java`, `ai/AiTutorService.java`, `application.yml`;
  - `supabase/formal_assessment.sql` (`void_formal_session`), new `supabase/extraction/formal_researcher_queries.sql`;
  - tests `VerificationSessionTest`, `AiFilterTestSetsTest`, new `LinkBaseTest`;
  - `.env.test.example` (a comment only).
- **Launchers:** new `BACKEND/Start-CForge-LanTest.ps1` (manual phone test only); `BACKEND/Test-VerificationLink.ps1`
  updated to the B6-12 contract.
- **Docs:**
  - new: PHASE6_GCC_COMPARISON.md, FORMAL_RESEARCHER_GUIDE.md, MANUAL_AUDIO_CHECK.md, `BACKEND/CROSS-DEVICE-LAN-TEST.md`;
  - updated: the PHASE6_* documents, DATA_DICTIONARY, TEST_DATABASE, FORMAL_ASSESSMENT, ACADEMIC_CORRECTIONS,
    `docs/API_CONTRACT.md`, `BACKEND/EMAIL-VERIFICATION.md`;
  - evidence refreshed: engine-2026.12.6 runs kept as `*-engine-2026.12.6.*`.

**Docs:**
- `docs/API_CONTRACT.md`;
- `docs/research/`: DATA_DICTIONARY, TEST_DATABASE, CONTROLLED_EXTRACTION, RECOMPUTATION, RUBRIC_COVERAGE
  (regenerated), SUBSKILL_ALIGNMENT (regenerated, unchanged);
- `BACKEND/grading-service/tests/fixtures/research/HAND_CALCULATION.md`;
- new: the six PHASE6_*.md documents, ACADEMIC_CORRECTIONS_PHASES_1-6.md, and `phase6-evidence/` (17 files).

**Not changed:**
- `Start-CForge-Env.ps1`;
- every `.env` file;
- migrations (no table added; one SQL function changed, B6-17, applied to the isolated database only);
- thresholds, indicators, activities, sub-skills.

## 24. Updated version identifiers

| Identifier | Before | After | Why |
|---|---|---|---|
| ENGINE_VERSION | engine-2026.12.5 | engine-2026.12.6, then **engine-2026.12.7** | B6-01 to B6-07 and B6-11; then B6-14, B6-15, B6-19 |
| CONTENT_VERSION | 2026.12.3 | **2026.12.4** | B6-16 retagged one criterion of 1.5-M1 (text, weight and level unchanged) |
| RELEASE_ID | initial-207-hard-selected-1-substituted-1 | unchanged | activity set unchanged; see part 29 item 1 |
| Thresholds / model | provisional-2 / pdm-appendixB-2026.12-1 | unchanged | |

## 25. Automated test results

| Suite | Result |
|---|---|
| Vitest | 464 of 464 (36 files) |
| Grading service | 46 of 46 |
| JUnit | 71 run: 70 passed, 1 skipped (the opt-in live AI test) |
| Database integrity | 13 of 13 |
| Playwright e2e | 51 of 51 |
| Content validator | 0 problems |
| Typecheck | clean |
| Lint | 0 errors (3 warnings) |
| Build and bundle check | ok |
| Sync | 47 files |

Details: PHASE6_TEST_RESULTS.md.

## 26. Runtime test results

All on the isolated stack:

| Suite | Result |
|---|---|
| Authentication | 63 of 63 |
| Catalogue | 16 of 16 |
| Engagement | 16 of 16 |
| Formal | 61 of 61 |
| Researcher workflow F1–F7 | 32 of 32 |
| Integrated programming challenges | 23 of 23 |
| Real AI | 9 of 9, two runs |
| Provider failure | 10 of 10 |
| Phase 5 scenario suite | 32 of 32, four runs (the fourth on engine-2026.12.7) |
| Interpreter vs GCC | 578 of 582 identical; 1 both fault; 3.5-E2 intended UB; 2 documented limits |
| Recomputation | 2 runs, reproducible |
| Measured timings | part 21 |

## 27. Remaining limitations

By severity.

**Blocks technical completion:**
- the Supabase test project run (part 17).

**Blocks formal research:**
- real Forms A and B;
- `formal_assessment.sql` on the designated database (after a controlled extraction and approval);
- the decisions in part 29;
- the real-mailbox email test and the cross-device phone test (pending manual validation by the owner).

**Medium:**
- real audio and the NFR-PERF-05 timing (pending manual validation, MANUAL_AUDIO_CHECK.md);
- HTTPS on the deployment;
- visualizer traces without an independent oracle (second part of NFR-REL-08);
- performance targets undefined.

**Low:**
- 5 partially supported sub-skills; limitations L2 to L5;
- the AI filter is a pattern list (instructor review of sample answers);
- path, status and decision history derived from the event log rather than stored;
- the AI transcript is not stored (D28);
- browser coverage limited to Chromium in e2e;
- no keyboard accessibility audit.

## 28. Required academic document corrections

ACADEMIC_CORRECTIONS_PHASES_1-6.md has 47 items: 35 implementation alignments and 12 needing a decision (the
completion turned items 32 and 40 into alignments by the owner's decisions and added items 45–47: the verification
link signs nobody in, strict voiding of formal sessions, Level 2 never says where to put the fix). It covers
Phases 1–5 (including PHASE5 items 1–23 and PHASE4 §19) and 15 new Phase 6 items, among them:
- compile failures are not concept evidence;
- the diagnostic-criterion opt-in;
- the AI limit and the rule-based hint;
- millisecond timestamps;
- browser speech only;
- derived histories.

No RRL correction.

## 29. Required instructor and researcher decisions

1. Engine version within the study: analyse only engine-2026.12.7 or later, or bump the release id.
2. L1 was decided by the owner (B6-14). The researchers should note that it changes misconception counts compared with
   engine-2026.12.6.
3. Confirm the provisional thresholds and the 30–40 min diagnostic target.
4. Author and validate Forms A and B; adopt the rules in FORMAL_RESEARCHER_GUIDE.md §1.
5. Review sample AI Level 2 answers (the placement filter is in place).
6. Validate the rubric criteria, the sub-skill alignment, the 1.4-E5 substitution, 1.8-E2/E3/H1, and the challenge
   content.
7. FR-AI-12 transcript versus D28.
8. FR-RM-12: it is now a student-facing recommendation only. Decide whether instructors should also see it.
9. Set the performance and availability targets.
10. Approve creating the Supabase test project, and later applying `formal_assessment.sql` to the designated database.

**None of these has been approved. No approval is implied.**

## 30. Final technical and research readiness assessment

- **Technical completion: done**, except what needs the owner's accounts, devices or approvals.
  - Every requirement has an evidence-based status.
  - Every defect found (B6-01 to B6-20) was fixed and retested.
  - All automated suites pass on the final build: Vitest 464, grading 46, JUnit 70 + 1 skipped, e2e 51.
  - Diagnosis was evaluated across all 48 sub-skills (43 fully, 5 partially supported).
  - The interpreter agrees with GCC on every defined-behaviour reference program.
  - Grading, mastery, verification, reinforcement, challenges, formal isolation and retention were verified on the
    isolated stack.
  - Research calculations are reproducible.
- **Runtime validation: isolated local stack only.** The Supabase test project is the outstanding blocker.
- **Pending manual validation:** the real email and cross-device phone test (owner), and real audio.
- **Deployment readiness: not assessed.** No deployment was authorized, so HTTPS was not tested.
- **Academic alignment and instrument validation: not done.** No instructor or researcher review has taken place.
- **Research readiness: not ready.** It needs the decisions in part 29, validated formal forms, the formal migration,
  and the open items in part 27 (PHASE6_RESEARCH_READINESS.md). No claim is made that CForge improves students' skills.
