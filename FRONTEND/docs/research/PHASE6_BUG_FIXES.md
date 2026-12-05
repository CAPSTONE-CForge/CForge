# Phase 6: defects found and fixed

Each defect follows the Phase 6 procedure:
1. reproduce;
2. requirement;
3. expected and actual;
4. root cause;
5. smallest fix;
6. regression test;
7. retest;
8. related regression;
9. versions;
10. documentation.

No threshold, indicator definition, research scope, activity count, sub-skill or methodology was changed. Two candidate
changes were withdrawn because they would have changed established behaviour (§B6-04, and "not changed" at the end).

Versions after Phase 6 (including the completion work, B6-12 to B6-20):
- `ENGINE_VERSION` **engine-2026.12.7**:
  - engine-2026.12.6 for B6-01 to B6-07 and B6-11;
  - engine-2026.12.7 for B6-14, B6-15 and B6-19, because the diagnosis (and the interpreter's printf output) changed.
- `CONTENT_VERSION` **2026.12.4**:
  - 2026.12.3 until B6-16 retagged one criterion of 1.5-M1;
  - criteria, levels, scores, activities and objectives are otherwise unchanged;
  - B6-06 made one criterion diagnostic evidence, which changes no CAR or completion value.
- `RELEASE_ID` `initial-207-hard-selected-1-substituted-1`, unchanged (207 activities, 161 practice / 46 ICV).
- Backend fixes B6-08, B6-09, B6-12, B6-17, B6-18 and B6-20 are identified by the deployed `software` version stamp.
  B6-17 changes the SQL function `app.void_formal_session`.

---

## B6-01: a submission that does not compile was diagnosed as a concept weakness
- **Reproduce:** 1.1-M1 reference with one semicolon removed. The diagnosis named a sub-skill (11 of 45 such probe
  variants).
- **Requirement:**
  - FR-DIAG (diagnosis from evidence);
  - the Phase 6 brief: "Avoid falsely diagnosing weaknesses when insufficient evidence exists".
- **Expected:** compiler error reported; no sub-skill named.
  **Actual:** the unevaluated criteria counted as failed diagnostic evidence.
- **Root cause:** `evaluate.ts` passed every diagnostic criterion to `diagnose()` even when nothing was evaluated.
- **Fix:** `const diagnosticChecks = compiled ? checks.filter((c) => c.diagnostic) : []`. Unmet criteria still count as
  unmet for completion and CAR.
- **Regression test:** `tests/phase6-diagnostics.test.ts` (B6-01, two tests).
- **Retest:**
  - probe syntax-typo: 45 of 45 unidentified;
  - runtime: a compile failure on 1.1-E2 is unidentified, stamped engine-2026.12.6 (`phase6-evidence/auth-results.txt`).
- **Related regression:** compile errors that are themselves concept evidence (for example `E_ARG_NOT_ADDRESS`) are
  still diagnosed through signal 1 (scenario C/D, Phase 5 suite rerun 32/32).
- **Files:** `FRONTEND/src/engine/grading/evaluate.ts`.

## B6-02: the consequence was named instead of the cause
- **Reproduce:** 1.4-H1 with `for (int i; …)`. `W_UNINIT_READ` was followed by `E_OUT_OF_BOUNDS`, and 3.2.bounds was
  named.
- **Requirement:** FR-DIAG; identify the sub-skill the evidence points to.
- **Expected:** 1.5.init-before-use. **Actual:** 3.2.bounds (58 probe variants).
- **Root cause:** pattern priority ranked bounds above the uninitialized read, regardless of order.
- **Fix:** in `diagnose.ts`, when an uninitialized read occurs before the first runtime error, it is named first; the
  runtime error stays a candidate.
- **Regression test:** B6-02 (two tests: the cause case, and a runtime error on its own is still named).
- **Retest:** probe uninitialized: 86 named 1.5.init-before-use, 0 other.
- **Related regression:** off-by-one-bound is still 41 of 43 named 3.2.bounds.
- **Files:** `FRONTEND/src/engine/grading/diagnose.ts`.

## B6-03: printf format slips diagnosed as value-vs-address
- **Reproduce:** `printf("%d", avg)` with `double avg`. The result was `E_PRINTF_TYPE` → M_STAR_AMP →
  3.1.value-vs-address.
- **Requirement:** FR-DIAG, no false diagnoses.
- **Expected:** the error is reported; it is not & / * confusion. **Actual:** value-vs-address named.
- **Root cause:** one error code was used for three different format errors.
- **Fix:** a floating value with `%d`, or a non-string with `%s`, now raises `E_PRINTF_FORMAT`, which is not mapped to
  any sub-skill. A pointer with `%d` stays `E_PRINTF_TYPE` (value vs address).
- **Regression test:** B6-03 (two tests).
- **Retest:** 10 false diagnoses removed in the probe.
- **Files:** `FRONTEND/src/engine/c/interpreter.ts`, `FRONTEND/src/content/misconceptions.ts` (comment).

## B6-04: the all-tests-failed explanation claimed other checks passed
- **Reproduce:** every test of 1.2-E2 fails. The reason said "… did not pass while the other checks of your code did".
- **Requirement:** FR-DIAG-explanation accuracy.
- **Expected:** a truthful explanation. **Actual:** false contrast.
- **Root cause:** a fixed sentence.
- **Fix:** the contrast is said only when some test passed.
- **Withdrawn first attempt:** Phase 6 first made the test-tag signal require a passing test. That contradicted two
  established, tested decisions (`tests/diagnosis.test.ts` single-tag rule; `tests/scenarios.test.ts` scenario E,
  documented in PROGRESS.md), so it was reverted. The remaining limitation (L1 in PHASE6_DIAGNOSTIC_COVERAGE.md) needs
  an instructor or researcher decision.
- **Regression test:** B6-04 (two tests).
- **Retest:** 431 → 439 unit tests pass, with scenario E unchanged.
- **Files:** `FRONTEND/src/engine/grading/diagnose.ts`.

## B6-05: false "malloc without sizeof" for one-byte elements
- **Reproduce:** `char *s = malloc(n + 1);` gave `W_MALLOC_NO_SIZEOF` and a 3.3.alloc-size diagnosis.
- **Requirement:** correct C semantics (`sizeof(char)` is 1); no false diagnosis.
- **Expected:** no warning for `char`; a warning for `int *a = malloc(n)`. **Actual:** a warning for both.
- **Root cause:** the interpreter did not know the allocation's target type.
- **Fix:** an `allocTarget` is set while evaluating an initializer or assignment to a pointer. It is cleared across
  function calls (`callUser` wrapper), so a callee's `malloc` does not inherit the caller's type. The warning is skipped
  when the target type is one byte wide.
- **Regression test:** B6-05 (three tests, including the callee case).
- **Retest:** probe malloc-bytes: 12 of 12 still named 3.3.alloc-size.
- **Files:** `FRONTEND/src/engine/c/interpreter.ts`.

## B6-06: 1.4-E5 could not diagnose its own sub-skill (the known 1.4-E5 → 1.4.void-result gap)
- **Reproduce:** `int showScore(int s) { printf(…); return s; }`. Every test passes, the signature criterion fails, and
  the diagnosis was "unidentified".
- **Requirement:**
  - FR-DIAG;
  - the Phase 6 brief, which names this gap;
  - the substitution 1.4-E5 for 1.4-E3 (Phase 5).
- **Expected:** 1.4.void-result. **Actual:** unidentified (rubric criteria are non-diagnostic by default).
- **Root cause:** an added criterion is diagnostic only when it replaces a dropped name-dependent pattern.
- **Fix:** an explicit opt-in, `D(rule, skills, pattern, why)`, in `content/rubric.ts`, used for exactly one criterion.
  It records why failing that criterion while the tests pass can only mean the sub-skill. The criterion's level, skills
  and CAR contribution are unchanged.
- **Regression test:** B6-06 (three tests: diagnosed; the reference passes; a wrong text is not diagnosed through the
  criterion).
- **Retest:**
  - runtime, Phase 5 suite: "repeated value-returning 1.4-E5: diagnoses 1.4.void-result, 1.4.void-result; misconception
    probable ×2".
- **Files:** `FRONTEND/src/content/rubric.ts`.

## B6-07: using a void result inside the tests had no pattern
- **Reproduce:** the 1.4-E2 void starter. The harness reports `E_VOID_USE`; the diagnosis was unidentified.
- **Requirement:** FR-DIAG (signature signal).
- **Expected:** 1.4.void-result. **Actual:** unidentified.
- **Root cause:** `HARNESS_TO_PATTERN` had no entry for `E_VOID_USE`.
- **Fix:** `E_VOID_USE: 'M_RET_VOID'`.
- **Regression test:** B6-07 (two tests; an `int` function that prints still gives 1.4.return-not-print).
- **Files:** `FRONTEND/src/content/misconceptions.ts`.

## B6-08: events stored at exactly .000 ms were replayed out of order (learner model)
- **Reproduce:**
  - the Phase 5 runtime suite failed once, intermittently;
  - in the RTA scenario, a remediation opened after the first 2.2-E1 mistake, although 3.1 had been applied;
  - the stored events replayed in order showed no remediation.
- **Requirement:**
  - FR-PG / FR-CPR, the learner model derived deterministically from the event log;
  - FR-CCA-12 (recomputation identical).
- **Expected:** events folded in time order. **Actual:** an event at `…:31.000` was served as `…:31Z` and sorted after
  `…:31.020Z`, because `'Z' > '.'`. The engine orders events by comparing these strings.
- **Root cause:** `Instant.toString()` omits a zero fraction.
- **Effect:**
  - Rare: about 1 in 1,000 events.
  - When it happens, the event is processed after later events of the same second. In the observed case, the success
    that made 3.1 applied was processed after the mistake, which opened a cycle too early.
  - Stored data is unaffected (`timestamptz`), and the research recomputation normalizes times (`isoTime`), so
    extractions and recomputed indicators were never affected.
- **Fix:** `com.cforge.backend.api.Times.iso()` always writes three-digit milliseconds. It is used for event times
  (served and returned on append) and draft times.
- **Regression test:** `TimesTest` (2 tests, including string order equals time order).
- **Retest:**
  - runtime: an event moved onto an exact second in the isolated DB is served as `.000Z`, and string order equals time
    order (auth suite, 63/63);
  - Phase 5 suite 32/32 on two consecutive runs.
- **Related regression:** all Java tests pass (56, 1 skipped); DB integrity 13/13.
- **Files:** `BACKEND/cforge-backend/src/main/java/com/cforge/backend/api/Times.java` (new),
  `…/progress/LearningService.java`.

## B6-09: the predefined Hard Task 1 hint was refused by the AI rate limit
- **Reproduce:** live AI run. After 6 AI requests in a minute, the rule-based Level 1 hint of Hard Task 1 (1.1-H2)
  returned 429.
- **Requirement:**
  - Hard Task 1: one predefined Level 1 hint, no AI (Phase 4 owner decision);
  - the AI rate limit protects the AI service.
- **Expected:** the rule-based hint is always available (once per the hint rules). **Actual:** refused while the AI
  budget was used up.
- **Root cause:** `ai.admit()` ran for every hint or question, even when the grading service returned no AI context.
- **Fix:** `admit()` runs only when the AI context is not blank.
- **Regression test:** `AssistanceIsolationTest.aRuleOnlyHardHintDoesNotUseTheAiRateLimit`.
- **Retest:** live and invalid-key runs: 6 × 200, then 429, then the Hard Task 1 hint gives 200, recorded as
  `not_called` / `hard_activity`.
- **Related regression:** Hard Level 2, the Hard tutor and ICV are still refused; the AI limit still applies to Easy and
  Medium requests.
- **Files:** `…/progress/LearningService.java`, `…/progress/AssistanceIsolationTest.java`.

## B6-10: the frontend launcher served an older pinned revision
- **Reproduce:** `BACKEND/Start-Frontend.ps1` always checked out commit `72ade573…`, from before formal assessment, and
  warned "formal assessment is not yet implemented".
- **Requirement:**
  - the Phase 6 brief: "Do not use the pinned Start-Frontend.ps1 revision";
  - Phase 4 report §19 item 10: "the frontend launcher should build the current release".
- **Expected:** the frontend matches the backend started from the same folder. **Actual:** an older frontend against the
  current backend.
- **Fix:** the default now serves this working copy's checked API-mode bundle (`npm ci`, `check:bundle`, build,
  preview on 5173). The pinned revision is available only with `-Pinned`, with a warning that it is older.
- **Regression test:** none automated (PowerShell launcher); the script parses (PowerShell parser, 0 errors).
- **Retest:** not run end to end, because it would replace the user's running frontend on 5173. Manual check: stop the
  frontend, run `BACKEND\Start-Frontend.ps1`, open http://localhost:5173.

## B6-11: untagged criteria were labelled with a sub-skill in the stored evaluation
- **Reproduce:**
  - the catalogue review of 1.8-H1 (brief §6), with a submission that keeps a useless calculation;
  - the failed criterion "curve keeps every value it computes" is untagged in the content (Phase 5 tag decision) but
    appeared in the evaluation result as `skills: ["1.4.store-return"]`.
- **Requirement:**
  - the Phase 5 tag decisions (SUBSKILL_ALIGNMENT.md), which say not to add inaccurate tags;
  - FR-CCA-04 (evidence records), FR-CCA-10 (criterion-level results).
- **Expected:** an untagged, non-diagnostic criterion carries no sub-skill. **Actual:** `checkSkills()` fell back to the
  sub-skill of the criterion's misconception pattern. This affected 8 released criteria: 1.4-H3, 1.8-H1, 1.8-H3, 3.3-M2,
  3.4-M1, 3.4-H1, 3.5-H2 and 3.6-M3. In one of them, 3.5-H2's terminator criterion was labelled 3.2.bounds.
- **Effect:**
  - None on completion, CAR, diagnosis, adaptation or the research indicators. The engine reads the catalogue's tags,
    sub-skill evidence comes only from diagnostic criteria, and the recomputation does not read criterion tags.
  - The wrong labels were visible only in stored evaluations (`app.evaluations`, extraction query 3), where a reader
    could take them as tags.
- **Fix:** `checkSkills()` returns no sub-skill for a non-diagnostic criterion without its own tag. Diagnostic criteria
  keep the pattern fallback.
- **Regression test:** `tests/phase6-diagnostics.test.ts` B6-11 (two tests).
- **Retest:**
  - all suites (Vitest 441, grading service 46, e2e 49, validator 0 problems);
  - runtime catalogue checks 16/16 (`phase6-evidence/catalog-results.txt`);
  - Phase 5 scenario suite 32/32 on the restarted stack (`phase5-suite-rerun-3.txt`).
- **Version:** included in engine-2026.12.6, which had not been released.
- **Files:** `FRONTEND/src/engine/grading/evaluate.ts` (synced to the grading service).

## B6-12: opening the verification link signed in whichever browser or device opened it
- **Reproduce:**
  - register on a PC, then open the emailed link on a phone;
  - `POST /auth/verify-email` returned `{status: "verified", session}`, so the phone was signed in and opened the
    dashboard.
- **Requirement:**
  - the owner's cross-device requirement: "Email verification alone must not authenticate an unrelated browser or
    device";
  - FR-AUTH (account verification);
  - NFR security.
- **Expected:** the link verifies the address only, and only the original registration session continues.
  **Actual:** the link acted as a sign-in credential.
- **Root cause:** `AuthService.verifyEmail` issued a new session in the verification transaction (the earlier A6
  design).
- **Fix:**
  - `verifyEmail` consumes the token (row lock, single use) and returns only `{status: "verified"}`;
  - used, expired, unknown and replaced tokens are refused as before (409 for used links).
- **Regression tests:**
  - `VerificationSessionTest`: `verifiedLinkAuthenticatesNobody`, and `rejectedLinkNeverIssuesSession` for each refusal;
  - the auth runtime driver, check 18 (`phase6-evidence/auth-results.txt`): the link response carries no session;
  - `BACKEND/Test-VerificationLink.ps1` updated to the new contract.
- **Retest:** Maven 71 tests (1 skipped: DatabaseIntegrityTest without a test database); auth runtime checks on the
  isolated stack.
- **Not yet done: real email and a real phone.** Both are **pending manual validation** by the project owner
  (`BACKEND/CROSS-DEVICE-LAN-TEST.md`).
- **Files:** `BACKEND/cforge-backend/.../auth/AuthService.java`, `VerificationSessionTest.java`,
  `BACKEND/Test-VerificationLink.ps1`, `BACKEND/EMAIL-VERIFICATION.md`, `FRONTEND/docs/API_CONTRACT.md`.

## B6-13: the registering browser had to continue without a session from the link
- **Requirement:**
  - the PC continues automatically, without credentials;
  - the phone shows the exact confirmation texts;
  - expired registration sessions, invalid or used links and connection failures are handled.
- **Fix (frontend):**
  - `openVerifyLink` never signs in. It tells the browser's other tabs that the address was verified, and continues
    only if this browser holds the pending session of the verified account.
  - `checkVerified` (polled every 5 s while visible, at once on becoming visible or on a signal from another tab) loads
    the dashboard with the browser's own session once the server reports it verified. On 401 (the session ended) it
    stops polling and shows the sign-in page with a note.
  - `Verify.tsx` shows the confirmation card with the owner's exact texts, "Already verified", "Link expired",
    "Link not valid", and "The link could not be checked" with Try again.
- **Regression tests:**
  - `e2e/verify.spec.ts`, 10 tests:
    - the phone confirmation without sign-in, even if a server sent a session;
    - the PC continuing by itself;
    - an expired registration session;
    - a connection failure with Try again;
    - continuation in the same browser and in a second tab;
    - polling;
    - "Check now";
    - invalid and used links.
    The "Link expired" card is covered by the unit-level API tests, not by an e2e test.
  - `tests/api-verification.test.ts`.
- **Retest:** e2e 51/51, Vitest 464/464.
- **Pending:** the real cross-device run (manual validation).
- **Files:** `FRONTEND/src/state/store.ts`, `FRONTEND/src/state/verifyWatch.ts`, `FRONTEND/src/pages/Verify.tsx`.

## B6-14: when every test failed, the activity's test tag was named without other evidence (limitation L1, owner's decision)
- **Reproduce:** 1.2-E2 with `width + height` instead of `width * height`. Every test fails, and 1.2.use-params was named
  through the tests, although nothing showed that the parameters were ignored.
- **Requirement:**
  - FR-DIAG;
  - "Avoid falsely diagnosing weaknesses when insufficient evidence exists";
  - the project owner's decision on L1 (Phase 6 completion §4).
- **Expected:** with every test failed, the shared tag is named only when a failed diagnostic criterion of that
  sub-skill, or the trace comparison, agrees. **Actual:** the tag alone decided.
- **Fix:**
  - in `diagnose.ts` signal 2, `allFailed` requires corroboration;
  - otherwise the later signals decide, or the result stays unidentified;
  - the tag stays a candidate in either case.
- **Regression tests:**
  - `tests/phase6-diagnostics.test.ts` B6-14 (6 tests);
  - the established `tests/diagnosis.test.ts` single-tag case was replaced by its B6-14 counterpart, deliberately,
    because that rule is what the decision changed;
  - scenario E unchanged.
- **Retest:**
  - probe test signal 50 → 9;
  - other mistakes named as the partially supported sub-skills 11 → 0;
  - Phase 5 scenario suite and learners A–F pass.
- **Version:** engine-2026.12.7.
- **Files:** `FRONTEND/src/engine/grading/diagnose.ts` (synced to the grading service).

## B6-15: a static local made ordinary, and a parameter never used, were not diagnosed
- **Reproduce:**
  - 1.5-E2 with `static int count = 0;` written as `int count = 0;`;
  - 2.7-E1 with `return a > 2 ? a : 2;` (b ignored).
  - Both were unidentified, and 1.5.lifetime and 1.2.use-params had no specific channel (two of the seven partially
    supported sub-skills, Phase 6 completion §3).
- **Fix:**
  - `designGaps(src, refSrc, fn)` in `criteria.ts` compares the student's function with the reference when the trace
    finds the first wrong value in a student function and no step rule explains it:
    - a reference `static` local declared without `static` → 1.5.lifetime;
    - a reference parameter never mentioned in the student's body → 1.2.use-params.
  - Used in `findDivergence`, whose explanation names the variable or parameter.
  - Given helper functions and globals are excluded.
- **Not diagnosed (by design):**
  - a wrong operator (the parameter is read);
  - structural differences in parameter count or position;
  - whole-program activities whose first wrong step is in `main`.
- **Regression tests:**
  - B6-15 (10 tests, including negative cases);
  - a reinforcement cycle for 1.2.use-params, from two different wrong 2.7-E1 submissions, through the real adaptive
    engine.
- **Retest:**
  - probe drop-static 6/6 → 1.5.lifetime;
  - ignore-param 10/26 → 1.2.use-params, 0 named as anything else;
  - 3 earlier no-base-case variants that removed a parameter's only use moved from unidentified to 1.2.use-params;
  - no other earlier variant changed.
- **Effect:** 43 fully / 5 partially supported (was 41 / 7).
- **Version:** engine-2026.12.7.
- **Files:** `FRONTEND/src/engine/grading/criteria.ts`, `divergence.ts`, `scripts/diagnostic-coverage.ts`,
  `scripts/diagnostic-matrix.ts`.

## B6-16: 1.5-M1's static-local criterion carried the wrong sub-skill
- **Reproduce:** the 1.5-M1 criterion "Use a static local variable" was tagged with the pattern of 1.5.local-scope
  (`M_SCOPE`).
- **Expected:** 1.5.lifetime (keeping a value between calls). **Actual:** local-scope.
- **Fix:** `skills: ['1.5.lifetime']` on that criterion. Its text, weight and level are unchanged.
- **Regression test:** B6-16 (1 test).
- **Version:** content 2026.12.4 (a tag change is a content change).
- **Files:** `FRONTEND/src/content/bank/functions.ts`, `FRONTEND/src/content/version.ts`.

## B6-17: voiding a formal session that did not exist, or was finished, reported nothing
- **Reproduce:** `select app.void_formal_session('<wrong id>', 'reason')` completed silently. A researcher could believe
  that a session had been voided.
- **Requirement:**
  - FORMAL_ASSESSMENT.md (researcher control of sessions);
  - "nothing silently ignored".
- **Fix:**
  - an empty reason is refused;
  - only `authorized` or `in_progress` sessions are voided;
  - otherwise the function raises "formal session … was not voided: it does not exist, is completed, or is already
    void".
- **Retest:** `phase6-evidence/formal-guide-results.txt` (F5 checks) and `formal-results.txt` on the isolated stack.
- **Files:** `BACKEND/cforge-backend/supabase/formal_assessment.sql`.
- **Note:** apply it to a test database first. The designated research database was not changed.

## B6-18: an AI Level 2 answer told the student where to put the fix
- **Reproduce:**
  - live Level 2 answers on the isolated stack (Gemini, engine-2026.12.6 run): "You can provide this information by
    placing a function prototype at the top of your file.";
  - the first completion run: "Have you considered providing a prototype for your function at the top of your file…".
  - Both prescribe the edit by position.
- **Requirement:**
  - Level 2 is guidance without the solution (SRS AI rules; Phase 6 completion §11);
  - the filter must refuse answers that hand over the change.
- **Fix:**
  - the instruction now says "Never tell the student which change to make, what to add, or where in the file to put
    it";
  - a `PLACEMENT` rule refuses an editing verb followed within 8 words by a position (top/beginning/end of the file,
    above/before/after main, the call, the loop or the return). The answer is then replaced by the curated fallback,
    with the outcome `rejected:placement`.
- **Regression tests:** `AiFilterTestSetsTest`, with 5 prohibited sentences (both live ones included) and 3 permitted
  cause explanations.
- **Retest:** live run 2: 18 model calls, 12 accepted, 4 no response, 2 `rejected:placement`, and the Hard Task 1 hint
  `not_called / hard_activity` (`phase6-evidence/ai-live-results.txt`).
- **Not claimed:** the filter is a pattern list. It cannot prove that no answer ever leaks a fix; instructor review of
  the answers remains open.
- **Files:** `BACKEND/cforge-backend/.../ai/AiTutorService.java`, `AiFilterTestSetsTest.java`.

## B6-19: printf output differed from GCC for flags, %e, %g and %u
- **Reproduce (scripts/gcc-programs/04_printf_formats.c):**
  - `%+d` and `% d` ignored their flags;
  - `%05d` of -42 printed `00-42`;
  - `%e` printed a one-digit exponent;
  - `%g` used JavaScript's formatting;
  - `%u` of a negative 32-bit value printed it as negative.
- **Requirement:** NFR-REL-08 (agreement with a standard C compiler for the supported subset).
- **Fix:**
  - `cExp` (exponent with at least two digits);
  - `cGeneral` (C's %g rules: precision, exponent switch, trailing zeros removed);
  - `%u` via `>>> 0`;
  - the + and space flags for d, i, f, e, g;
  - zero padding after the sign, and none for s, c and p.
- **Regression test:** `tests/phase6-gcc-printf.test.ts` (5 tests; every expectation is GCC 13.2.0's output).
- **Retest:**
  - GCC comparison: 582 programs, 578 identical (PHASE6_GCC_COMPARISON.md);
  - every released reference output is unchanged.
- **Version:** engine-2026.12.7.
- **Files:** `FRONTEND/src/engine/c/interpreter.ts`.

## B6-20: mailed links could not point to a PC on the local Wi-Fi for the manual phone test
- **Reproduce:** with `CFORGE_FRONTEND_URL=http://192.168.x.y:5173` the backend refused to start ("Use HTTPS for
  non-local verification URLs"), so the owner's requested cross-device test could not be set up.
- **Fix:**
  - an opt-in, test-only switch `CFORGE_ALLOW_PRIVATE_HTTP_LINKS` (default false) accepts plain http for a private IPv4
    address (10/8, 172.16/12, 192.168/16) only;
  - host names and public addresses still need HTTPS;
  - the check is `VerificationService.checkLinkBase`.
  - `BACKEND/Start-CForge-LanTest.ps1` sets the switch only for the manual test. It refuses:
    - a non-private or foreign address;
    - a network whose Windows profile is not Private;
    - a database without the test marker, or the database of `.env`.
- **Regression test:** `LinkBaseTest` (15 cases: the switch off and on, public and named hosts, malformed bases).
- **Retest:**
  - Maven 71 tests;
  - the launcher's refusals checked on this PC (public, out-of-range and foreign addresses refused; the Wi-Fi profile
    is Public, so it refuses to start).
- **Files:** `VerificationService.java`, `application.yml`, `LinkBaseTest.java`, `BACKEND/Start-CForge-LanTest.ps1`,
  `BACKEND/CROSS-DEVICE-LAN-TEST.md`, `.env.test.example`.

## B6-21: the same browser ended up with two Dashboards after the link was opened in a new tab (6 December 2026)
- **Reproduce:** register, keep the Verify tab open, then open the emailed link in the same browser (the email client
  opens a new tab). Both the link tab and the registration tab opened the Dashboard.
- **Requirement (owner):** on the same device, the link confirms the verification, and the original registration page
  logs the student in and opens the Dashboard "instead of opening another dashboard page". No refresh, no second
  sign-in, no credentials.
- **Fix (frontend only):**
  - after the server verifies the link, and only if this browser's pending session is that account, the link tab asks
    over the browser's `cforge-auth` channel whether a registration tab is waiting (`handOffToWaitingTab`, 800 ms);
  - a waiting Verify page answers and checks the server at once, even while hidden, then opens the Dashboard with its
    own session and shows "Email verified";
  - the link tab then shows only "Email Verified Successfully!" with "Go back to the CForge tab where you registered:
    you are logged in there and your dashboard is open." and "You may now close this page.";
  - if no tab answers (registration tab closed, or no BroadcastChannel), the link tab continues to the Dashboard as
    before.
  - Unchanged: the link authenticates nobody (B6-12), and other devices see the existing confirmation (B6-13).
- **Regression tests:**
  - `e2e/verify.spec.ts`: the registration tab continues and the link tab only confirms; with the registration tab
    closed, the link tab continues;
  - `tests/verify-watch.test.ts`: the handoff is answered by a hidden waiting tab; nobody answers when none is open;
  - `tests/api-verification.test.ts`: the link tab opens no Dashboard of its own when the registration tab answers.
- **Retest:** Vitest 493/493, e2e 56/56.
- **Pending:** the real email run (manual validation), with the cross-device test.
- **Files:** `FRONTEND/src/state/verifyWatch.ts`, `FRONTEND/src/state/store.ts`, `FRONTEND/src/pages/Verify.tsx`.

---

## Not product defects (test-side corrections, recorded for honesty)
- **Catalogue driver:**
  - it first assumed that 1.8-H1 has exactly one untagged criterion; it has one untagged mandatory criterion and four
    untagged supplementary quality criteria, all non-diagnostic;
  - one of its checks could never fail.
  Both were corrected before the reported run.
- **Probe operators:**
  - `occurrences()` first did not apply lookahead operators;
  - `loop-no-progress` produced syntax errors.
  Both were corrected before the reported runs.
- **Auth driver:**
  - it first expected 400 where the API returns 422 (validation);
  - it did not know the 60 s resend cool-down or the forgot-password throttle (both correct behaviour);
  - its first client-event tampering checks sent a wrong request shape. They were corrected and re-run, and the
    engagement driver repeats them with the correct shape.
- **Formal driver:** it first picked the wrong extraction result set (query 5 has two statements). Corrected and re-run.

## Considered and not changed
- **The all-tests-failed tag rule:** kept during the Phase 6 audit (B6-04), then changed by the owner's decision in
  the completion (B6-14).
- **A void function given an `int` return outside SO 1.4:** not made diagnostic, to avoid false cross-module cycles.
- **Thresholds, research scope, indicators, the 207 activities, the 23 submodules and 48 sub-skills:** unchanged.
