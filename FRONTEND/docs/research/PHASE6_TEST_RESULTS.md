# Phase 6: test results

**Branch:** VERONA_BRANCH, working copy (uncommitted, as instructed).

**Release stamps:**
- `initial-207-hard-selected-1-substituted-1`;
- engine-2026.12.7 (Phase 6 completion; engine-2026.12.6 runs are kept as `*-engine-2026.12.6.*` evidence);
- content 2026.12.4;
- model pdm-appendixB-2026.12-1;
- thresholds-2026.12-provisional-2.

**Environment:**
- Windows 11, Node 25.6.0, OpenJDK 17.0.17, Vitest 5.1.2, Playwright 1.65.1 (Chromium).
- Database: an isolated local PostgreSQL 17 cluster on port 55432, created for this run from all repository migrations
  and carrying the `app.test_environment` marker. Every runtime driver refuses to run without the marker.
- Mail: a local SMTP sink on port 2525. No real mailbox was used. Real delivery and the cross-device phone test are
  **pending manual validation** by the project owner (#19).
- AI: the real Gemini API, through the backend's ignored `.env` key, read by the launcher into the backend process
  only. The key was never printed or copied.
- **The designated research Supabase database was not touched.** The Supabase test project has not been created
  (blocker; see TEST_DATABASE.md §Phase 6).

Accounts were all synthetic (`@cforge-synthetic.test`). No real participant took part.

Statuses: **passed**; **failed**; **skipped** (not run by design, with the reason); **blocked** (could not run in this
environment); **pending manual validation** (a procedure exists and a person must perform it); **measurement** (no
pass/fail criterion). "Environment" names where it ran. Final regression: 4 December 2026, after every change.

| # | Suite | Total | Passed | Failed | Skipped | Blocked | Environment | Evidence |
|---|---|---|---|---|---|---|---|---|
| 1 | Frontend unit and integration (Vitest), 36 files | 464 | 464 | 0 | 0 | 0 | local, Node | `npx vitest run` (includes `phase6-diagnostics` 33, `phase6-learners` 8, `phase6-gcc-printf` 5) |
| 2 | Grading service (Vitest) | 46 | 46 | 0 | 0 | 0 | local, Node | `BACKEND/grading-service`: `npx tsc -b && npx vitest run` |
| 3 | Backend (JUnit, Maven offline) | 71 | 70 | 0 | 1 | 0 | local, JDK 17 | `mvn -o test`. Skipped: `AiLiveEvaluationTest` (explicit opt-in; live AI tested at runtime, #12). `DatabaseIntegrityTest` runs 0 tests without `CFORGE_TEST_DB_URL` (#4). New: `LinkBaseTest` 15 (B6-20), placement cases in `AiFilterTestSetsTest` (B6-18), `VerificationSessionTest` (B6-12) |
| 4 | Database integrity (JUnit against the isolated DB) | 13 | 13 | 0 | 0 | 0 | isolated PG 17 | `CFORGE_TEST_DB_URL=… mvn -o test -Dtest=DatabaseIntegrityTest` (Phase 6 run; the completion changed only the `void_formal_session` function, B6-17, which these read-only checks do not cover) |
| 5 | End-to-end (Playwright, Chromium) | 51 | 51 | 0 | 0 | 0 | local, mocked API at the network layer | `npx playwright test` (1.0 min), including `verify.spec` 10 |
| 6 | Content validator | 1 run | 0 problems | 0 | – | – | local | `npm run validate:content` (345 activities, 207 released, 852 tests, 48 sub-skills) |
| 7 | Typecheck (app and tools) | 1 run | clean | 0 | – | – | local | `npm run typecheck` |
| 8 | Lint (oxlint) | 1 run | 0 errors | 0 | – | – | local | 3 React-hook style warnings (AuthPreview.tsx 2, Verify.tsx 1); not errors |
| 9 | Build and API-bundle check | 1 run | ok | 0 | – | – | local | `npm run build`, `npm run check:bundle`: 11 JS files, no reference-answer line among 452 checked |
| 10 | Shared engine sync (frontend → grading service) | 47 files | in sync | 0 | – | – | local | `sync-shared.mjs --check` |
| 11 | Runtime: authentication, sessions, isolation, C execution limits, event times | 63 | 63 | 0 | 0 | 0 | isolated stack (backend 18080, grading 18081, PG, SMTP sink) | `phase6-evidence/auth-results.txt` (rerun after B6-20, engine-2026.12.7) |
| 12a | Runtime: real Gemini, valid key (two runs) | 9 ×2 | 9 ×2 | 0 | 0 | 0 | isolated stack, real Gemini | run 1 (before the B6-18 widening): `ai-live-results-run1.txt`; run 2: `ai-live-results.txt`, `ai-live-responses.json` |
| 12b | Runtime: provider failure (invalid key) | 10 | 10 | 0 | 0 | 0 | isolated stack, invalid key | `phase6-evidence/ai-badkey-results.txt` |
| 13 | Runtime: formal pre/post with fixture forms | 61 | 61 | 0 | 0 | 0 | isolated stack, fixture forms FX-A / FX-B | `phase6-evidence/formal-results.txt` |
| 13a | Runtime: researcher workflow F1–F7 (FORMAL_RESEARCHER_GUIDE.md) | 32 | 32 | 0 | 0 | 0 | isolated stack | `phase6-evidence/formal-guide-results.txt` |
| 14 | Runtime: client events, engagement and laboratory records | 16 | 16 | 0 | 0 | 0 | isolated stack | `phase6-evidence/engagement-results.txt` |
| 14a | Runtime: integrated programming challenges (access, grading, reinforcement) | 23 | 23 | 0 | 0 | 0 | isolated stack, engine-2026.12.7 | `phase6-evidence/ipc-results.txt` |
| 15 | Runtime: Phase 5 scenario suite (diagnosis, cycles, RTA, ICV gate, substitutions) | 32 ×4 | 32 ×4 | 0 | 0 | 0 | isolated stack | `phase5-suite-rerun-1/-2/-3.txt` (engine-2026.12.6); `phase5-suite-rerun-4.txt` (engine-2026.12.7, after B6-14 to B6-20) |
| 15a | Runtime: released catalogue, substitutions, unpublished, reserved and challenge access, 1.8-H1 criterion | 16 | 16 | 0 | 0 | 0 | isolated stack | `phase6-evidence/catalog-results.txt` |
| 15b | Measured response times (one client, sequential; no load test, no threshold) | 4 measures | – | – | – | – | isolated stack | measurement: `performance-measured.txt` (login median 252 ms, catalogue 9 ms, evaluation 9 ms, events 3 ms) |
| 15c | Client-side computation times (no threshold) | 10 measures | – | – | – | – | local, Node | measurement: `performance-client.txt` (learner model 0.8 ms from 29 events; trace 0.2–1.6 ms; grading 0.3–4.9 ms) |
| 16 | Research recomputation (exclusion and test-only inclusion) | 2 runs | 2 | 0 | – | – | isolated DB extraction | `phase6-evidence/recompute-*-LOG.txt` |
| 17 | Diagnostic probe (mutation of the released reference solutions) | 937 variants | – | – | – | – | local | measurement: `diagnostic-probe-summary.txt`, `diagnostic-matrix.json` (641 identified, 226 unidentified, 70 pass; 43 fully / 5 partially supported) |
| 17a | Interpreter vs GCC 13.2.0 (NFR-REL-08) | 582 programs | 578 identical, 1 both fault | 0 | – | – | local, MSYS2 UCRT64 | `gcc-comparison.txt`, PHASE6_GCC_COMPARISON.md (3.5-E2 intended UB; 2 documented limits) |
| 18 | Supabase test project | – | – | – | – | **blocked** | not created (needs the owner's Supabase account and approval) | TEST_DATABASE.md §6 |
| 19 | Real email delivery and the cross-device phone test | – | – | – | – | **pending manual validation** (the owner performs it) | private Wi-Fi, TEST database only | `BACKEND/CROSS-DEVICE-LAN-TEST.md` (C1–C12) |
| 20 | Real speech audio (the browser's voice), NFR-PERF-05 timing | – | – | – | – | **pending manual validation** (e2e uses instrumented speech) | – | MANUAL_AUDIO_CHECK.md |

## Notes on individual suites

**#3 Backend.** Added in Phase 6:
- `TimesTest` (2) for B6-08;
- `AssistanceIsolationTest.aRuleOnlyHardHintDoesNotUseTheAiRateLimit` for B6-09;
- `VerificationSessionTest` for B6-12;
- the placement cases for B6-18;
- `LinkBaseTest` (15) for B6-20.

**#5 End-to-end.** These tests mock the API at the network layer, so they check the browser behaviour:
- verification (including the cross-device and second-tab cases);
- reset with automatic sign-in;
- formal assessment UI restrictions;
- visualizer and voice-over control.

Server behaviour is checked by #11 to #15.

**#11 Authentication.** It covers:
- register and duplicate registration (case-insensitive);
- password length;
- every protected endpoint refused while unverified;
- verification status only with a session;
- mail delivered to the sink;
- unknown token;
- resend cooldown (60 s, 429) and resend to another address (403);
- an older link invalidated by a resend;
- a link opened on another device verifies but signs nobody in (no session in the response, B6-12), and the original
  session sees the change and continues;
- a used link (409);
- wrong password and unknown address give the same 401;
- logout and use of the ended token;
- a tampered token;
- an expired session;
- forgot for an unknown or a known address (both 204);
- reset with an automatic new session that ends older sessions;
- the reset link cannot be used twice;
- the old password stops working;
- a throttle that does not reveal accounts;
- an expired reset link (410), which changes nothing;
- a compile failure is not diagnosed (B6-01) and is stamped engine-2026.12.7;
- server-only events refused;
- a client-supplied result is ignored;
- no solution or hidden test in the served catalogue;
- no cross-student reads;
- C execution limits: endless loop, 2 GB allocation, output flood, file, shell, environment and network access,
  unbounded recursion;
- millisecond event times (B6-08).

**#12 AI.** Valid key, in both runs:
- Hard Task 1 gives the Level 1 hint from the rules (`not_called / hard_activity`; Gemini is never called on Hard) and
  refuses Level 2 and the tutor;
- Hard Tasks 2/3 (ICV) refuse the hint and the tutor;
- a free-text question is refused;
- one metadata row per answered request, with no text columns.

Run 1, 18 calls: 13 accepted, 5 `unavailable:no_response` (no usable answer from the provider; the curated fallback was shown). It exposed a
Level 2 answer that said where to put the fix, which the first placement filter let through. Run 2, after widening the
filter (B6-18), 18 calls: 12 accepted, 4 no response, 2 `rejected:placement` (replaced by the curated fallback). These
are live rejections by the content filter.

Invalid key: every allowed request fell back to the rule-based text and was recorded with `fallback = true`. In both
valid-key runs and the invalid-key run, the Hard Task 1 hint was still given after the AI limit was reached (B6-09).

**#13 Formal.** For each phase:
- no session until the researcher authorizes one; not yet open or expired sessions refused;
- every learning-support endpoint refused during the session (hints, tutor, evaluations, narration, lab records,
  progress reset);
- tasks served with no hints, solutions or hidden tests;
- the student sees compiler and runtime messages only;
- a repeated network request is stored once; a task not on the form is refused;
- no restart or submission after finishing;
- server-side grading with the form version stored.

Across both phases:
- the learner model is unchanged;
- a second open session is refused by the unique constraint;
- a progress reset leaves formal and AI records unchanged;
- append-only triggers apply on formal and AI records;
- extraction runs read-only, exports no secrets, and lists the test student as synthetic.

`formal_assessment.sql` was applied only to the isolated database.

**#16 Recomputation.** On the same 508 synthetic events:
- With the normal exclusion: 0 students, 32 synthetic accounts excluded (508 events).
- With an empty exclusion list (test-only inclusion): 32 students, 447 attempts, 1,985 indicator rows (685 "Not
  available", each with a reason), 6 transfers, 3 resets.
- Both runs gave identical results on a second fold.
- The exclusion rule itself was not changed. Test-only inclusion is done by supplying an empty list to the recompute
  script, not by editing it.

**#17 Probe.** A measurement, not a pass/fail suite:
- 937 variants (21 operators): 641 identified, 226 unidentified, 70 still passing (equivalent mutations);
- engine-2026.12.6 (19 operators): 905 variants, 652 / 184 / 69. The change is explained in
  PHASE6_DIAGNOSTIC_COVERAGE.md §1 (B6-14 removed uncorroborated attributions; B6-15 added two operators);
- results per sub-skill and per operator: PHASE6_DIAGNOSTIC_COVERAGE.md.

## Not done, and why
- **Load and stress testing:** not run against shared services (brief §19). No throughput threshold is defined in the
  SRS, so none was invented.
- **Real Supabase test project:** not created. Everything ran on the isolated local stack instead (#18).
- **Real email, the cross-device phone test and real audio:** pending manual validation (#19, #20). The owner performs
  the email and phone tests. Accounts were not marked verified to stand in for delivery: the runtime drivers mark only
  their own new synthetic accounts verified in the isolated database, and they claim nothing about delivery.
- **HTTPS:** not tested. There is no deployment, and deploying was not authorized. Links accept plain http only for
  localhost, or for a private address when the test-only switch is on (B6-20).
