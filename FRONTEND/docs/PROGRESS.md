# CForge frontend — progress log

One entry per phase: what changed, what is left, known issues. Newest last.

## Phase 0 decisions (confirmed by the student owner)

1. **Baseline:** the unzipped prototype is the starting point. After the move to the new repository it is part of the migration commit (see below).
2. **`supabase-schema.sql` is kept out of git.** The database schema belongs to the backend team. The file is in the original zip and in the local backup (`CForge-backup/`).
3. **`build` and `memory` activity kinds:** some existing Easy activities will be converted in Phase 3, keeping the total at 345.
4. **Program-mode tests:** the interpreter gets `scanf`/stdin (Phase 2), so whole-program activities can have several tests.

## Migration to the new repository (2026-11-28)

- **Why:** the old repository (`Anorev12/CForge`) was deleted. The work moved to `CAPSTONE-CForge/CForge`, branch `CARCUEVA_BRANCH`, folder `FRONTEND/`.
- **What was kept:** the old local commits (prototype baseline, Phase 0 audit, Phase 1) were never pushed. They are preserved only in the local backup: `CForge-backup/cforge-old-history.bundle`, plus a file copy in `CForge-backup/Frontend/`.
- **What was squashed:** the new branch starts with one migration commit that contains the prototype and Phase 1.
- **Paths:** every `Frontend/` path in docs, scripts and config is now `FRONTEND/`.
- **Branch layout:** on the new remote, `CARCUEVA_BRANCH` held only `README.md`; the `BACKEND/`, `FRONTEND/` and `DOCUMENTS/` folders exist on `main`. `FRONTEND/` was created on the branch with the same path, and `BACKEND/` and the root `README.md` were not touched.

---

## Phase 1 — Architecture, service layer, API contract (done)

**For the backend team: `docs/API_CONTRACT.md` is a draft, to be agreed with the backend team.** One open decision is where grading runs. In the frontend, grading is defined by `src/engine/c` and `src/engine/grading`. The options, in no particular order:
- **(a)** keep grading in the browser for the prototype;
- **(b)** the backend calls a separate grading service;
- **(c)** the backend team re-implements grading.

The trade-offs are listed in the contract (§0). The decision belongs to the backend team. `npm run export:content` exports the content for any option.

**What changed**
- **Folders:** moved to the §3 layout with `git mv`, so history is kept: `app/`, `pages/`, `components/`, `engine/c`, `engine/grading`, `adaptive/`, `content/`, `services/{api,…}`, `state/`.
- **API contract:** `src/services/api/types.ts` holds every DTO, and `docs/API_CONTRACT.md` lists 17 endpoints with screens, status codes, visibility tiers, assistance rules and the diagnosis order.
- **Services:**
  - Auth, Content, Progress, Evaluation and Tutor each had an in-browser implementation (localStorage, via a `KeyValueStore`; removed 2026-12-01, now the test reference server) and an Api implementation (fetch + JWT).
  - An env switch chose between them (removed 2026-12-01).
  - Attempts have a single write path: evaluation grades *and* records them.
- **Event log:** progress is now an append-only log (attempt, assist, diagnostic_response/completed/reset, quickcheck_response, lab_run).
- **Adaptive engine:** a new pure module, `src/adaptive`, computes the whole learner model from events: statuses, unlocking, difficulty, regression, sub-skill remediation (confirm, then reinforce, then resume or integration), recommendations and the decision log. The old mutable `engine.ts` is removed.
- **Sub-skill catalogue:** 48 sub-skills across the 17 technical objectives. The 38 prototype misconceptions became error patterns, each linked to one sub-skill.
- **Grading:**
  - `grade()` returns a no-reveal `EvaluationDTO`. Only the sample test shows its expected output; other visible tests show the first mismatching line; hidden tests show pass/fail and sub-skills only. Trace, build and memory results never include the answer.
  - `diagnose()` applies the §8 signal order and never guesses.
- **Pages:**
  - All were rewritten against the new store and model, and there is a new sign-in/registration page.
  - The quick check can no longer be skipped. During remediation the original challenge is read-only, dependents are locked, and only the reinforcement path is offered.
  - The Workspace has a skill bar with no score and results grouped by sub-skill. On Hard there are no hints, voiceover or quick questions.
  - On trace tasks the visualizer stays locked until a pass or two wrong tries, and using it earlier makes the try guided.
  - Locked modules on the Dashboard now name their exact missing prerequisites.
- **Tooling:**
  - `.nvmrc` (24), `.env.example`, and `.gitignore` entries for `.env*` and test output.
  - A `.gitattributes` scoped to FRONTEND/, enforcing LF line endings.
  - Vitest and Playwright.
  - New scripts: `typecheck`, `test`, `test:e2e`, `validate:content`, `export:content`, `check`.
  - `build:single` now works on Windows (cross-env).
- **Docs:** `API_CONTRACT.md`, `FRONTEND_ARCHITECTURE.md`, `HOW_CFORGE_WORKS.md`.

**Checks:** typecheck ✔ · lint 0 errors (warnings only) ✔ · Vitest 6/6 ✔ · Playwright 3/3 ✔ · content validator 345/345 ✔

**What's left (next phases)**
- **Phase 2:** `scanf` + stdin; structured trace events for divergence; port `scripts/t1.ts` to Vitest.
- **Phase 3:**
  - sub-skill tags on every test and check, plus `skillsUsed`;
  - per-activity hints and fields;
  - dedicated quick-check items;
  - ≥2 diagnostic items for 3.3, 3.4, 3.5, 2.3, 2.4, 2.5 and 2.6, plus params and mini-task items;
  - build and memory activities;
  - multiple program-mode tests;
  - a stricter validator.
- **Phase 4:** trace divergence; remediation tests in depth; stop for review.

**Known issues**
- Learner cases are disabled until Phase 7.
- Test tags are still empty, so diagnosis uses diagnostics, concept checks and signatures for now. Reinforcement falls back to the sub-skill's own objective.
- Quick checks reuse diagnostic items tagged with the sub-skill until Phase 3 adds dedicated ones.
- The main JS chunk is about 960 kB (mostly CodeMirror). It will be split in Phase 6.
- Vitest 5 officially supports Node 22, 24 and 26. Local runs on Node 25 work but print an engine warning; use Node 24.

---

## Phase 2 — C interpreter extensions (done)

**What changed**
- **`scanf` and `getchar`:**
  - They read the test's prepared standard input (`RunOptions.stdin`; tests already carry an optional `stdin`).
  - `scanf` supports `%d %i %u %ld %f %lf %c %s`, literal text and `%*` (skip), and returns the number of items read, or `-1` at the end of input.
  - A conversion without an address, e.g. `scanf("%d", x)`, is a compile-time-style error, `E_SCANF_NOT_ADDRESS`, mapped to the sub-skill “gets an address with &”.
- **Structured trace events**, collected on every run, even without snapshots: `call` (arguments), `ret` (value), `write` (target, owner, via `direct`/`pointer`/`init`), `out`, `heap` (malloc/calloc/realloc/free) and `input`. Pointer values are recorded by what they point to (`&score`), not by teaching address, so a student's run and the reference run can be compared step by step. Phase 4 uses this for trace-divergence diagnosis.
- **Tests:** the print-only smoke script `scripts/t1.ts` is replaced by `tests/interpreter.test.ts`, with 21 tests covering execution, snapshots, compile diagnostics, runtime faults, warnings, `scanf`/`getchar` and trace events.
- **Disclosures** (in-app and `HOW_CFORGE_WORKS.md`) are updated: input is supported from prepared stdin; there is no interactive keyboard.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 27/27 ✔ · content validator 345/345 ✔ · build ✔

**Known issues / left for later**
- Type errors are still detected while running, so only executed paths are checked. This is documented.
- No program-mode activity uses stdin yet. Phase 3 converts some, so they get several tests.
- The Workspace has no free "standard input" box for custom runs yet (Phase 5).

---

## Phase 3 — Content model and sub-skill tagging (done)

**What changed**
- **Sub-skill tagging** (`src/content/tagging.ts`):
  - Every activity has `skillsUsed`, and every test and concept check has at least one sub-skill tag. All 345 activities and 851 tests are tagged.
  - Tags are inferred by transparent rules from the reference solution, the test drivers and the check patterns. Per-test refinement uses what the test checks: a passed address, a variable printed after the call, a returned value, NULL, an empty string, a base-case input.
  - Explicit overrides live in `bank/conversions.ts`.
  - A tag may only name a sub-skill the objective is allowed to use: its own, its direct prerequisites', or the closure for integrated objectives.
- **New activity kinds**, keeping 5/5/5 per objective and 345 in total:
  - **5 build activities:** 1.1-E3, 1.1-E5, 3.1-E5, 3.3-E2, 2.6-E2.
  - **6 memory activities:** 1.5-E1, 2.1-E1, 3.1-E1, 3.4-E1, 2.5-E1, 3.2-E1. Their answers are computed by running an instrumented copy of the program.
  - Kinds are now trace 31, code 229, fix 74, build 5, memory 6.
- **Stdin tests:** 17 value-based whole-program activities now read their values with `scanf` and have 3 tests each, so a hard-coded answer fails. 18 program-mode activities keep one output test, as a documented exception:
  - pointer-repair programs, where a given `scanf(&x)` would reveal the `&` being taught;
  - call-order programs, whose output is fixed by their structure.
  The validator lists them.
- **Items:**
  - 7 new diagnostic items, so every technical sub-topic has at least 2 (34 in total), now covering all 7 types including **params** and **mini-task**.
  - 39 dedicated **quick-check items**, one for each sub-skill another objective builds on.
  - Corrected sub-skill tags on 10 prototype items.
- **Per-activity fields:** 3-level hints generated from the primary sub-skill, constraints, expected behaviour and evaluation criteria. Build activities show their code context.
- **Reinforcement pool:**
  - *Own pool:* activities tagged with the sub-skill. When fewer than 4 are tagged, Easy/Medium activities of its own objective top it up.
  - *Contextual pool:* activities of the original objective that exercise the sub-skill or a sub-skill founded on it (e.g. 2.2 “passes &var” for 3.1 “gets an address with &”).
  - The path and the engine's success counting use the same pool.
- **Validator** (`npm run validate:content`), which now exits non-zero on any problem. It checks:
  - every reference solution on every test, stdin included;
  - that no starter already passes under the real grader, no-leak check included;
  - tags present and allowed;
  - build answers available, and memory answers re-computed;
  - ≥2 diagnostic items per sub-topic, a quick check for every suspectable sub-skill, all 7 item types;
  - every item answer: repair code really broken, mini-task references pass, memory and arrow answers probed with the interpreter, order answers matched against real program output;
  - lab walkthroughs that exist.
- **Disclosures:** tags are rule-inferred and hints are generated; both need instructor review.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 37/37 ✔ (including the validator as a test) · content validator 0 problems ✔ · build ✔ · Playwright 3/3 ✔

**Known issues / left for later**
- Per-test tags differ within an activity in only 28 activities. In most activities the tests share the activity's tags, so the test signal (§8.2) singles out a sub-skill mainly when tests are single-tagged or tagged differently. Trace divergence (Phase 4) covers the rest.
- Hand-authored per-activity hints are still missing; the generated ones are used.

---

## Phase 4 — Adaptive engine, diagnosis and strict remediation (done; review stop)

**What changed**
- **Trace-divergence diagnosis** (§8.4, `src/engine/grading/divergence.ts`), for code that runs but behaves wrongly. It runs the student's code and the reference on the same failing test, compares their caller-visible events (calls, returns, writes through pointers or into the caller, output, heap operations), and maps the first differing step to a sub-skill:

  | First differing step | Sub-skill |
  |---|---|
  | a write through a pointer was expected but a local copy changed | 2.2 / 3.1 / 2.5 / 3.4 / 2.4 (by target) |
  | a function printed instead of returning | 1.4 |
  | the returned value lost its decimals | 1.2 |
  | the same lines printed in a different order | 1.3 |
  | a callback was never called | 2.6 |
  | a helper was never called | 1.3 |
  | a recursive call did not move toward the base case | 1.6 |
  | a free was missing, or an allocation was the wrong size | 3.3 |

  Only sub-skills the objective may use are named. Messages never state expected values, and for hidden tests they name nothing from the test. Function-pointer calls are now marked in the trace.
- **The full §8 order is now active:** diagnostics → test tags → check tags → divergence → signature, then an honest "could not identify a specific sub-skill".
- **Slip branch:** after a passed quick check, the Workspace opens the tutor with the targeted Level 1 hint already fetched, and the next try counts as guided. On Hard activities no hint is given, because Hard has none.
- **Tests:** 31 new unit tests.
  - `tests/adaptive.test.ts`: status rules, no single response, Applying/Demonstrated, verification rule, guided vs independent, Hard without hints, difficulty down/up with explanation and walkthrough, regression locking dependents, diagnostic never marking mastery, paths differing between students A and B, the trace reveal rule, visualizer-before-pass, remediation locking, contextual pool, integration branch, slip rule.
  - `tests/diagnosis.test.ts`: all five signals plus the honest fallback, on real wrong submissions.

**How the rules work now (for the review)**
1. **Remediation locking.** A failed attempt in practice or verification whose diagnosed sub-skill lies in a prerequisite objective (anywhere in the dependency closure), or whose sub-skill's *foundation* does, opens a remediation:
   - **Quick check:** 1–2 dedicated items. It cannot be skipped; the service rejects a skip with 422.
   - **While active:**
     - the original challenge is read-only and cannot be submitted, and its exact code is saved;
     - every objective that depends on the weak objective is locked;
     - only the reinforcement (or integration) activities are open;
     - a persistent banner shows progress (for example "1 of 2 independent successes").
   - **Reinforcement:** 2 independent successes on activities that exercise the sub-skill, contextualized ones first if the skill was applied in isolation before.
   - **Resume:** the challenge reopens with the saved code. A pass confirms integrated competency. A fail on the same sub-skill leads to integration practice; a fail on a different prerequisite sub-skill opens a new remediation.
2. **Sub-skill diagnosis:** the five signals in order, never guessing. A sub-skill is named only when the evidence singles it out.
3. **No-reveal feedback:**
   - Only the sample test shows expected output.
   - Other visible tests show the first mismatching line; hidden tests show pass/fail and their sub-skills.
   - Trace results mark lines without the expected output.
   - The visualizer unlocks after a pass or two wrong tries. Using it earlier makes the try guided; after a reveal, independent credit needs a different activity.
   - Hints never contain code or expected output, and Hard has no hints, voiceover or tutor questions.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 68/68 ✔ · content validator 0 problems ✔ · build ✔ · Playwright 3/3 ✔

**Open questions for the review**
- **Server-side enforcement of locks.** Locks are enforced by the client's engine (the store refuses to submit). A modified client could still call `POST /evaluations` directly. Making the server refuse (for example `403` on E1 when the engine denies access) would **change the API contract**, so it needs the user's decision.
- **Pushing:** nothing has been pushed to `CAPSTONE-CForge/CForge` yet.
- **Branch layout:** `CARCUEVA_BRANCH` on the new remote held only `README.md`; `main` has `BACKEND/`, `FRONTEND/` and `DOCUMENTS/`. A fast-forward merge of `origin/main` is possible if wanted.

**Left for Phases 5–7:** Workspace polish (predict-first on Easy code tasks, a custom stdin box), the remaining page work and accessibility pass, learner cases A–E replayed through the real engine, Playwright end-to-end flows (diagnostic → path, Scenario C/D/E, reset), and the final docs.

### Phase 4 — fixes found in a pre-review check (separate commit)
- **Memory activities now follow the predict-first rules too.** Before the fix, Run & Visualize opened after any check, even a failed one, which showed the final memory. Now:
  - the visualizer unlocks only after a correct prediction or two wrong tries;
  - opening it earlier needs a confirmation and makes the try guided;
  - two wrong memory predictions count as a reveal, in the engine and in the assistance computation alike.
  The Workspace gate itself has no automated test yet (Phase 7 end-to-end); the engine rules are unit-tested.
- **Hidden-test diagnostics no longer leak.** A compiler, runtime or warning message raised while running a hidden test now keeps only its code, severity, location and the student's own line number, with a generic message. Before the fix, it could quote names from the hidden `main()`.
- **Two tests now test what they claim:**
  - hidden-test divergence uses a case where only the hidden test fails;
  - the slip test is deterministic (2 items: the first right keeps `confirm`, the second right gives `slip`).
- **The API contract is unchanged since Phase 1.** A Phase 3 use of `ActivityDTO.program` for build activities was reverted; build activities show their code from `starter`, which the DTO already had. Only the `types.ts` comment was corrected: `program` serves trace *and* memory activities, as it already did in Phase 1.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 71/71 ✔ · content validator 0 problems ✔ · build ✔ · Playwright 3/3 ✔

---

## Review changes after Phase 4 (2026-11-28)

- **Merge:** `origin/main` merged into `CARCUEVA_BRANCH` (a merge, not a rebase), bringing in `BACKEND/` and `DOCUMENTS/` unchanged. All checks passed. The push was refused with **HTTP 403: the GitHub account has no write permission on `CAPSTONE-CForge/CForge`**. The team leader must grant it.
- **Escalation rule** (`src/adaptive/fold.ts`): a mistake traced to a prerequisite sub-skill depends on that prerequisite's status.
  - **Not yet at Applying Independently:** the quick check opens immediately, as before.
  - **Already applied:**
    - The first occurrence is treated as a mistake in the current objective, with a plain-language decision and the hints for that objective.
    - If the same suspected sub-skill recurs within the next 2 attempts on that objective, the quick check opens. Attempts on other objectives don't count.
    - Otherwise the watch expires. A 2.2 sub-skill founded on 3.1 counts as the same mistake as its 3.1 foundation.

  Tests are in `tests/escalation.test.ts` (both branches, expiry, foundation, other objectives). Existing scenario tests now repeat the mistake.
- **Backend requirement (contract, still Draft):** E1 must refuse grading for an activity that is locked for the student, answering `403 FORBIDDEN` with `details.reason = "ACTIVITY_LOCKED"`. The contract shows the error format. The in-browser services (removed 2026-12-01; now the test reference server) enforced it too, so they kept behaving like the contract. Frontend behaviour is unchanged.
- **Single-test exceptions:** all 18 now have at least one concept check (13 added), tagged with an allowed sub-skill. The validator fails any program-mode activity with one test and no check.
- **Learner cases C and D:** Settings then offered them as a separate account that replays real submissions through the store, grader and engine: 14 reference passes, then the first real mistake. The student then repeats the mistake in the browser to see the escalation, quick check, reinforcement and resume. A unit test covers both (now `tests/learner-cases.test.ts`).
- **Browser tests:**
  - `e2e/remediation.spec.ts`: the full Scenario C flow — quick check with no skip, banner, read-only original, locked activities, reinforcement through the UI, resume with the saved code, integration confirmed.
  - `e2e/visualizer-lock.spec.ts`: the trace and memory visualizer locks.
- **Bug found by the browser test, fixed:** a passed reinforcement activity dropped out of the shown top-6 path, so its page flipped to "Not available" and hid the success feedback. The access check now uses the whole pool, and finished practice stays viewable (read-only) in later stages. A unit test covers it.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 80/80 ✔ · content validator 0 problems ✔ · build ✔ · Playwright 6/6 ✔

---

## Phase 5 — Workspace and no-reveal feedback (done)

Most of §12 was built in Phase 1 and tightened in Phase 4. Already in place:
- a skill bar with no score: objective, sub-skills used, status, difficulty, assistance, hints left, and whether the try counts as independent or guided;
- the problem panel; the CodeMirror editor with Run & Visualize, Check My Skill, and Reset behind a confirmation;
- the large memory visualizer: frames, parameters, returned values, teaching addresses, pointer arrows (dashed red when invalid), heap, console, highlighted changes, step controls, voice, transcript;
- the bottom drawer: compiler diagnostics, console, and feedback grouped by sub-skill;
- the rule-based tutor (3 levels plus quick questions);
- the Hard restrictions; and the no-reveal tiers.

This phase added:
- **Predict first on Easy code tasks.** The first Run & Visualize asks what the sample (or program) will print. After the run, CForge says whether the prediction matched, or at which line it first differs. This is formative and never affects grading or independence.
- **A standard-input box** for whole-program activities that read input, prefilled with the sample input, so students can run their own inputs.
- **The problem panel collapses on desktop too.** The editor and visualizer then take the full width.
- **Browser test:** `e2e/workspace.spec.ts` — the predict-first panel and comparison, and a custom stdin run.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 80/80 ✔ · content validator 0 problems ✔ · build ✔ · Playwright 7/7 ✔

**Known limits:** the voiceover reads each step's narration (calls, variable and pointer changes, heap operations, errors), not a separately timed script. There is no separate "repeat this step" control; Replay restarts from step 1.

---

## Phase 6 — Remaining pages, accessibility and performance (done)

All §13 pages were rebuilt on the event-log model in Phase 1. They are:
- **Dashboard:** recommendation with its reason, status-weighted progress with a "not a validated measure" caveat, module locks naming the exact prerequisites, path, strengths and weaknesses, weak sub-skills, recent activity, independent vs guided, integrated readiness.
- **Learning Path:** each objective's status, lock reason, "skipped — demonstrated" marker and difficulty, the student's own order of work, and the decision log.
- **Module and Objective pages:** the three-part overview, sub-skills with their status, the competency record, and the 15 activities with a recommended tag and access locks.
- **Labs:** formative, and runs are logged as `lab_run` events.
- **Integrated Challenges:** the sub-skills each objective combines, readiness, and integration history.
- **Analytics:** every §13 indicator, computed only from events.
- **Settings:** theme, voice, provisional thresholds, Reset Progress, learner cases (removed from the app 2026-12-01), the limits disclosure (now "How CForge works and its limits"), and copy-as-JSON.

This phase added:
- **Dialog accessibility:** focus moves into the dialog (to the safe button, so Enter never confirms a destructive action), Tab stays inside, focus is restored on close, and the dialog is labelled by its title.
- **A visible focus ring** on every focusable element, and **44 px targets on touch screens** (`pointer: coarse`).
- **Code splitting:** the pages that use CodeMirror (Workspace, Labs, Diagnostic, Quick check) load on demand. The first download dropped from about 990 kB to 458 kB; the 521 kB editor chunk loads only when needed.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 80/80 ✔ · content validator 0 problems ✔ · build ✔ · Playwright 7/7 ✔

**Known limits:**
- The accessibility pass was manual. No automated audit (e.g. axe) runs.
- About 19 lint *warnings* remain. They are React fast-refresh hints for files that export helpers next to components, and affect development only.
- The Profile shows the name and email but can't edit them. The in-browser auth had no update endpoint, and adding one would change the contract.

---

## Phase 7 — Learner cases, tests and docs (done)

**What changed**
- **Learner cases A, B and E** added (C and D came after Phase 4). All five replay real submissions through the store, grader and engine into a separate, labelled account (since 2026-12-01 they are test fixtures only, `tests/support/learner-cases.ts`):
  - **A:** skill check strong in 1.1/1.2 and weak in 1.4. Both strong skills are verified with one Hard each, then 1.4 is recommended before 1.3.
  - **B:** two independent Easy passes raise 1.4 to Medium; two Medium failures bring it back to Easy with an explanation and an interactive walkthrough.
  - **E:** all 17 technical objectives demonstrated. The mixed problem 2.7-M1 (min/max through pointers, average through return; its tests are hand-tagged) is answered with the pointers aimed at local copies. Only “writes *param, not param” is revisited.
- **Diagnosis fix:** harness *warnings* (such as an uninitialized read caused by the student's mistake) no longer block the test-tag signal. Only harness *errors* indicate a signature mismatch.
- **`Link` passes `data-testid` through.** Two test ids were silently dropped before.
- **Browser tests:** `e2e/scenarios.spec.ts` covers diagnostic → personalized path, the Scenario C slip branch, Scenario D, Scenario E and reset progress. The full set is now 12 tests.
- **Docs:** the README has learner-case and test sections; the architecture doc gains the learner-case module, the escalation rule, the 403 lock and code splitting; `HOW_CFORGE_WORKS.md` is current.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 83/83 ✔ · content validator 0 problems ✔ · build ✔ · Playwright 12/12 ✔

### Status against the definition of done (§18)

| Item | Status | Evidence / caveat |
|---|---|---|
| New student sees 0/23, 0/345, 0%, all Not Assessed, correct locks | ✔ | unit + e2e `new-student`, e2e reset |
| Interactive diagnostic, ≥2 items per sub-topic, sets starting points only | ✔ | 34 items, 7 types; validator; unit "never marks mastery"; e2e diagnostic → path |
| Paths differ between students; demonstrated skills skipped | ✔ | unit (Student A vs B), case A |
| Failures traced to a **sub-skill** (test tags, trace divergence) | ✔ (rule-based) | unit `diagnosis.test.ts`. Tags are inferred by rules and need instructor review. Within most activities the tests share tags, so divergence and the other signals do most of the work. |
| Remediation confirmed, targeted, enforced; resume; integration reassessed | ✔ | e2e `remediation.spec` (full loop), slip e2e, integration branch unit; server-side 403 in contract + reference implementation |
| Integrated problems list their sub-skills; only the failed one is revisited | ✔ (partly hand-tagged) | Integrated page; case E + e2e. Only 2.7-M1 has hand-made per-test tags. |
| No answers revealed | ✔ in the API shapes | unit + e2e. **The in-browser mode shipped the reference solutions in a lazy chunk** (disclosed; that mode was removed 2026-12-01). |
| Workspace centres on skill and memory visualization, no score | ✔ | e2e `workspace.spec` |
| All five learner cases work through the real engine | ✔ | unit A–E; e2e C, D, E |
| Analytics only from real interactions | ✔ | computed from the event log only |
| Works fully in the in-browser mode (removed 2026-12-01); API contract ready | ✔ · **Draft** contract | The Api* services are implemented but have never run against a real backend; none exists yet. |
| Tests pass, docs current, limits disclosed | ✔ | see Checks; `HOW_CFORGE_WORKS.md` + in-app disclosure |

**Still open (not claimed as done)**
- **The push is blocked.** GitHub refuses with HTTP 403: the account has no write permission on `CAPSTONE-CForge/CForge`.
- **Content review:** all content still needs instructor review, including the rule-inferred tags and the generated per-activity hints.
- **Accessibility:** the pass was manual; no automated audit runs.
- **Voiceover** reads step narration; it is not a separately timed script.
- **Profile:** name and email are shown but can't be edited (that would need a contract change).

---

## UI pass (in progress) — design tokens, shared components, Workspace

Visual direction: a calm paper-and-ink study tool. Colour carries meaning only (difficulty, competency status, errors, valid or invalid pointer arrows) and is always paired with text. Tokens live in `src/styles/tokens.css` (light and dark); the approved preview is `docs/ui/tokens.png` (dev-only route `#/tokens`, `npm run ui:shots` regenerates it). Screenshots are in `docs/ui/after` (the `before` set was removed on 2026-12-01: it showed the removed in-browser mode).

**New packages and why**

| Package | Why |
|---|---|
| `@fontsource/ibm-plex-sans` (400, 500, 600) | Interface font, bundled (no CDN), Latin subset only |
| `@fontsource/jetbrains-mono` (400, 500) | Code and memory cells, bundled |
| `@radix-ui/react-dialog` | Accessible dialog (focus trap and restore, Esc): the confirm dialog, `Modal`, mobile navigation |
| `@radix-ui/react-tabs` | Accessible tab list (arrow-key navigation) |
| `@radix-ui/react-tooltip` | Names for icon-only controls |
| `@radix-ui/react-dropdown-menu` | Account menu (profile and settings, sign out) |
| `@radix-ui/react-popover` | The "what counts as independent or guided" explanation |
| `@radix-ui/react-toggle` | Pressed-state buttons: theme, voiceover |
| `sonner` | Non-blocking toasts: difficulty changed, reinforcement complete, errors, editor reset |
| `vaul` | Mobile "Problem" drawer in the Workspace |
| `@codemirror/language`, `@lezer/highlight` | Token-based editor syntax colours (already installed as dependencies of CodeMirror) |

**Decision: the Workspace bottom panel is not a Vaul drawer.** In the Vaul version used (1.1.2), `modal={false}` is not passed to the underlying Radix dialog, so a "non-modal" drawer still marked the whole page `aria-hidden` and trapped focus. Browser tests caught it. The persistent panel (feedback, diagnostics, console) is a plain fixed region that peeks and expands; Vaul is kept for the modal mobile problem drawer.

**Done:** tokens applied globally; shared classes and primitives rebuilt (Tabs, Modal, Tooltip, Notice, pills); token-based CodeMirror theme; Visualizer redesign (valid arrows solid, invalid dashed with the state in words, icon controls); app shell (sidebar, header, remediation banner, account menu); Workspace and tutor restyled (14px panel text).
**Left:** Dashboard, Learning Path, Objective/Module, Labs, Analytics, Settings (each its own commit), then the `ux-audit` skill.

### UI pass — complete (all pages), with the ux-audit result

All pages are on the tokens: Workspace and Visualizer, Dashboard, Learning Path, Objective/Module, Labs, Analytics, Settings (plus Auth, Diagnostic, Quick check and Integrated). Each page has its own commit; the screenshots (light 1280, dark 1280, light 375) are in `docs/ui/after` (the `before` set was removed on 2026-12-01). `npm run ui:shots` regenerates them; `ui-shots/audit.spec.ts` prints the measured checks below.

**ux-audit (measured in a browser at 375 and 1280, 10 pages):**
- **Hard-rule fail found and fixed:** page-level horizontal overflow at 375px on the Dashboard (252px), the Pointer lab (80px) and Analytics (77px). Cause: grid children that could not shrink (a card header that did not wrap, a tile row of eight fixed tiles). Fixed in the shared `Card` and the Dashboard tile row. Re-measured: 0px overflow on every page.
- **Pass:** every input has a label; no text under 12px; the page never relies on colour alone (status pills have dots or ↻ plus the word); dialogs, drawers and menus come from Radix (focus trap and restore, Esc); reduced motion removes transitions and the changed-value animation (the left marker stays).
- **Notes, not fixed:** inline text links in lists measure under 32px tall on a mouse pointer. On touch screens the existing `pointer: coarse` rule raises them to 44px, which the desktop-emulated audit cannot see. The audit's glyph check (✓ ✗ ✅ ❌ in feedback text) was done by eye, not by script. No `.ux-profile.md` exists, so the audit used catalog defaults.

---

## Team-leader items (2026-11-30)

### Item 2 — answers kept out of the API-mode bundle
- **Problem:** the server-connected build still produced the lazily loaded `server-*.js` chunk (about 225 kB: every reference solution, hidden test, check pattern and item answer). Settings imported the learner-case launcher, and the launcher imported `content/server`. Anyone could download the chunk from `/assets/`.
- **Fix:** the launcher's import sits behind a build-time check, so the server-connected build leaves it out. Learner cases were already unavailable there.
- **Guard:** `npm run check:bundle` (now part of `npm run check`) builds the app and fails if any of 392 answer lines (reference-solution and hidden-test lines that appear nowhere in the public content) is in the JavaScript. Without the fix it reports all 392.
- The learner-case unit test now forces the in-browser mode, so a local `.env` no longer breaks it.
- Unchanged and intentional: lab "predict" answers are in the main bundle (formative, not graded); the in-browser mode still ships the answers in a lazy chunk (disclosed; that mode was removed 2026-12-01).

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 110/110 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 21/21 ✔

### Item 4a — thresholds fixed, no longer editable by students
- **Why:** thresholds were saved per student (P7), and the backend's grading service runs its lock check with the student's saved settings, so a student could loosen their own server-side locks from Settings.
- **Frontend:** the Settings section is gone; the engine always uses `THRESHOLDS` (`src/services/api/types.ts`, same values as the old defaults); `SettingsDTO` has no `thresholds`, and a value stored earlier is ignored and never sent back. The in-browser grading's lock check used the fixed values too.
- **Contract:** P7 carries no thresholds; §6 lists the fixed values the server must use.
- **Test:** `tests/thresholds.test.ts` stores "1 pass is enough" and checks that the lock still holds (it fails with the old lock code).
- No learner-case changes: the fixed values equal the old defaults.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 111/111 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 21/21 ✔

### Item 3 — password reset, confirm password, edit name, change password
- **Create account** asks for the password twice ("Confirm password"); a mismatch is caught in the browser.
- **Forgot password** (server only; the in-browser mode sent no email): "Forgot password?" on the Sign in tab opens `#/forgot-password`, which always answers the same way whether or not the account exists. The emailed link opens `#/reset-password?token=…`: new password twice, then the sign-in page says "Password changed. Sign in with your new password." Used, replaced, garbled and expired links explain themselves and offer a new link.
- **Settings → Profile:** edit the name in place (Esc cancels) and change the password (current password needed; a wrong one shows under its field and does not sign the student out). Both worked in the in-browser mode too.
- **Services:** `requestPasswordReset`, `resetPassword`, `updateName`, `changePassword` in both modes; the API client gains `PATCH`. Contract A9–A12 and `WRONG_PASSWORD` (422, never 401) were drafted first.
- **Tests:** `tests/account.test.ts` (in-browser services; API answer mapping), `e2e/account.spec.ts` (5 flows; the stand-in backend in `e2e/testBackend.ts` now answers A9–A12). Sign-up helpers fill the confirm field.
- **Screenshots:** `docs/ui/v2-account/` (`ui-shots/account.spec.ts`); `docs/ui/v2-verify/` regenerated (the Sign in tab now shows "Forgot password?").

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 117/117 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 26/26 ✔

### Item 9 — the two missing laboratory experiments
- Every one of the 17 technical subtopics now has an experiment of its own (17 in total).
- **SO 1.1, “Declare before you call”** (`functions/proto`): main calls area(); the student chooses how area() is announced (a prototype above main, the whole definition above main, or nothing) and whether the call passes two arguments or one. “Nothing” stops at `E_NO_PROTOTYPE`; one argument stops at `E_ARG_COUNT` (learn by breaking).
- **SO 2.1, “Copies stay in the function”** (`params/value`): pass by value only, no pointers. doubleIt() either changes its copy or returns the new value, and its parameter can share main’s variable name. main prints 7 after the copy is doubled; with “returns the new value” it stores 14.
- “Copy or address?” now belongs to SO 2.2 only. The sub-skills 1.1.prototype, 1.1.signature-match, 2.1.copy-semantics and 2.1.return-new-value open the new experiments as their interactive walkthrough; 2.1.value-or-address keeps “Copy or address?”, which is that choice.
- Not supported by the interpreter, so not offered: a prototype whose parameters differ from the definition (not detected).
- **Tests:** `tests/labs.test.ts` checks both predict-first answers against real runs, both compile errors, and that the 2.1 programs use no pointers. **Screenshots:** `docs/ui/v2-labs-new/`.
- **Backend:** recopy `content/labs.ts` and `content/subskills.ts` into the grading service; until then its catalog links those sub-skills to the older experiments, which still exist.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 117/117 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 26/26 ✔

### Item 13 — AI tutor, frontend side
- Hints and tutor answers carry `source: "ai" | "rules"` (missing means rules). AI-written text is labelled “AI-generated. It can be wrong: check it against your code and the memory visualizer.” The rule-based tutor answers `rules`.
- Tutor requests give up after 20 seconds and cancel the request (`TUTOR_TIMEOUT_MS`); other requests have no timeout. A busy server (429) disables the tutor buttons with a countdown taken from `Retry-After`. While a request runs the panel says “The tutor is thinking…” and further clicks are ignored.
- The Workspace tab read differently per mode (since 2026-12-01 it reads “Tutor”, and every answer is labelled by source); the disclosure says AI text is labelled. Hard activities still have no hints or questions. The Gemini key and the no-reveal check stay on the server (contract, Tutor).
- **Tests:** `tests/tutor-api.test.ts` (source, 429, the 20 s timeout with test timers, no timeout elsewhere, rule-based source); `e2e/tutor.spec.ts` (labels and the busy countdown against the stand-in backend, which now serves activities and the tutor).
- Known: one new React lint *warning* in `Tutor.tsx` (the auto-opened slip hint sets state inside an effect, as before; now flagged because it also sets the busy flag).

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 122/122 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 27/27 ✔

### Item 12 — connectivity
- **Problem:** a failed draft save was ignored, so code typed while offline was lost, and "Check My Skill" without a connection only showed an error.
- **Drafts:** every edit is also kept on this device (`src/services/outbox.ts`, per student) until the server confirms it. Drafts are sent with the time they were typed; the server keeps the newer one (contract P4). After a reload, a kept draft newer than the server's is shown.
- **Submissions:** every evaluation carries `clientRequestId` and `clientSubmittedAt`. If the server cannot be reached (no answer at all; an HTTP error is shown as before), the press is queued on the device and the student sees "Saved on this device". When the browser is back online, or the app opens, the queue is sent oldest first; a repeat with the same id is recorded once (contract E1). A queued submission the server refuses by then (for example, now locked) is dropped and its reason shown.
- **Status bar** under the header: "You are offline. Your code is saved on this device." plus how many submissions are waiting; while online with work still waiting, a "Send now" link.
- The in-browser services followed the same contract (idempotent E1, newest-wins drafts) and never needed the queue.
- **Known limit:** a queued submission keeps the context the engine gave it when the button was pressed.
- **Tests:** `tests/connectivity.test.ts` (offline draft, queue and resend with the same id, refusal, server error not queued, reference-server idempotency and newest-wins); `e2e/connectivity.spec.ts` (browser offline → queued → back online → checked once). The stand-in backend now grades with the real grader and answers drafts.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 128/128 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 28/28 ✔

### Compatibility fixes after item 12
- **P7 against today's backend:** the teammate's `PUT /me/settings` still requires a `thresholds` object (422 without it), so after item 4a every theme or voice change would have failed there. The API client now always sends the fixed `THRESHOLDS`; the contract says the server must ignore the field. This cannot loosen a lock, because the values are fixed. Test in `tests/thresholds.test.ts`.
- **CORS:** A11 is `PATCH /me`, so the contract's CORS rule now includes PATCH (the teammate's config allows GET, POST, PUT, DELETE and OPTIONS today).
- Checked read-only: the teammate's E1 and P4 handlers ignore the new extra fields (`clientRequestId`, `clientSubmittedAt`, `updatedAt`), so nothing breaks before the backend adopts them.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 129/129 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 28/28 ✔

### Item 11 — evidence records
Source: `docs/PROPOSAL_EXCERPTS.md` (Evaluation B terms; misconception states). All are computed by the engine from the event log and never change a competency status.
- **Identical resubmissions are counted once.** The server fingerprints each submission (`src/services/submissions.ts`: line endings and trailing spaces do not count) and marks a repeat with `duplicateOf`. The engine lists it but takes no new evidence from it: no counters, difficulty runs, remediation triggers or regression. The Workspace says “Same as an earlier submission”; Analytics marks it “counted once”.
- **Response time:** the Workspace measures the time the activity is visible (paused while the tab is hidden) and sends it as `activeMs`; the attempt stores `responseMs`. Analytics shows the median.
- **Abandonment:** the Workspace records `activity_opened` and `activity_left` (also on a closed tab, with keepalive). Attempted, not completed, and left after its last submission = abandoned; coming back or completing it clears it. Analytics shows the rate. The same events give each activity's first-seen time, for “unseen” activities (items 4b and 11).
- **Reset record:** Reset progress archives the history and writes a `progress_reset` record; earlier records stay. The engine folds only what came after the last reset. Analytics shows how many resets and the last date.
- **Misconception records** (student × objective × signature): suspected → probable → supported → resolved, by the team’s **proposed** transitions (`MISCONCEPTION_RULES`, configurable, pending team confirmation). Analytics lists them with a note that the rules are still to be confirmed. AI-suggested labels are not recorded yet (there are none).
- **Learner cases re-replayed through the real engine.** A and B: unchanged. **C, D and E changed:** each still replays the first mistake, but the editor now holds a *second try* with the same mistake plus a short comment, because pressing Check on the identical code would now be counted once and would no longer escalate. Their descriptions say so. The escalation, quick check, reinforcement and resume work as before (unit and browser tests).
- **Tests:** `tests/evidence.test.ts` (9: fingerprints, duplicate handling, response time, abandonment, reset record, misconception transitions and configuration); `e2e/evidence.spec.ts`; `helpers.submitTwice` now sends a second try. One existing assertion changed on purpose: an identical second pass of 1.1-M1 no longer moves 1.1 to Developing. Screenshots: `docs/ui/v2-evidence/`.
- **Backend:** recopy `src/adaptive` and `src/services/submissions.ts`; the grading service's `/evaluate` payload needs `responseMs`, `submissionHash` and `duplicateOf`; P2 accepts the two new event types; P5 archives and writes the reset record (contract).
- **Known limits:** opening and leaving events made while offline are not queued (drafts and submissions are); time is measured by the browser, so it is evidence, not proof.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 138/138 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 29/29 ✔

### Item 7 — primary indicators as Table 22 defines them
Source: `docs/PROPOSAL_EXCERPTS.md` (Evaluation B, Tables 22–23). `primaryIndicators()` in `src/adaptive/queries.ts`; Analytics → “Primary indicators” (screenshots `docs/ui/v2-indicators/`).

| Indicator | Table 22 formula | Before item 7 | Now |
|---|---|---|---|
| SCR | (successfully completed ÷ attempted activities) × 100, per module; independent (primary) and guided | not computed (closest: “Consistency”, solved ÷ attempted, all modules together) | per module; an activity is independent only if no assistance was used on it at all |
| CAR | (Σ satisfied applicable criteria ÷ Σ applicable criteria) × 100, final submission per activity, per objective; independent primary | not computed (closest: “Functional correctness”, tests passed ÷ tests run over every submission) | tests + mandatory concept checks of the final submission; a submission that does not compile meets none |
| HLCR | (Hard completed independently ÷ Hard attempted) × 100 | **wrong construct:** independent passes ÷ all passes (“hint-less completion”) | Hard activities only; the old construct is kept as the supplementary Independent Completion Rate |
| ARC | Σ unsuccessful submissions on completed activities ÷ completed activities | **wrong construct:** average submissions up to the first pass (= ARC + 1) | unsuccessful submissions only, on completed activities; identical repeats counted once |
| RTA | (transfer activities completed independently ÷ transfer activities assigned) × 100 | not computed | transfer task = the interrupted challenge resumed after reinforcement (no variant families yet) |

**Learner-case values** (state right after building each case; old → new):

| Case | old HLCR | new HLCR | old ARC | new ARC | SCR independent (new) | CAR (new, lowest objective) | RTA (new) |
|---|---|---|---|---|---|---|---|
| A | 100% | 100% (2 of 2 Hard) | 1 | 0 | Functions 100% (2 of 2) | 100% | — (none assigned) |
| B | 100% | — (no Hard attempted) | 1 | 0 | Functions 75% (6 of 8) | 1.4: 71% | — |
| C | 100% | — | 1 | 0 | Functions 100%, Pointers 100%, Params 67% (2 of 3) | 2.2: 0% (the first mistake does not compile) | — |
| D | 100% | — | 1 | 0 | as C | 2.2: 0% | — |
| E | 100% | 100% (34 of 34) | 1 | 0 | 100%, 100%, 96% (24 of 25) | 2.7: 0% | — |

The learner cases have no guided activities, so guided SCR is “none yet” everywhere; RTA appears once a remediation reaches its resume stage (unit test: Scenario C’s loop gives 0 of 1 before the resume and 1 of 1 after it). ARC drops from 1 to 0 in every case because the old value counted the successful submission itself; the new value counts only unsuccessful ones (attempts to correctness = ARC + 1).
- **Approximations (disclosed):** CAR’s rubric criteria are the tests and mandatory concept checks; “independent” covers hints, the visualizer before passing and revealed answers, but tutor questions and narration are not recorded yet; RTA as above.
- **Tests:** `tests/indicators.test.ts` (6 designed histories, one per formula plus the activity-level independence rule).
- No learner case changed; no status rule changed.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 144/144 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 29/29 ✔

### “Independent” aligned with the proposal (before item 4b)
- **Rule (Evaluation B):** a try is independent only without hints, AI explanations, narration or concept references. New `assist` kinds, recorded on the activity and counted as guided:
  - `tutor`: a tutor question (T2) — recorded by the server and returned with the answer, like a hint (T1);
  - `narration`: voice-over while stepping the visualizer, or “read aloud” in the tutor — recorded once per try through the single `speak()` function;
  - `reference`: the tutor’s “Concept reference” link or a prerequisite link in the Workspace — recorded once per try.
  `computeAssistance` (shared with the server) adds `assistance.help`; the engine’s independence check and the indicators use it; the decision log names what was used.
- **Visualizer (Table 15):** opening it early makes a try guided only on prediction tasks (trace, memory), where it shows the answer; on write and fix activities it is allowed. The engine and `computeAssistance` both apply this.
- **Learner cases A–E re-replayed:** no change at all in statuses, recommended difficulty, verification, remediation stage, guided counts or any indicator (the cases use no help).
- **Texts:** Workspace “What counts as independent or guided?”, the tutor panel, the voice-over tooltip, Analytics, and the disclosures (`HOW_CFORGE_WORKS.md`, in-app limits page). Contract §4 lists every `assist` kind and who writes it; T2 returns its `event`.
- **Tests:** `tests/independence.test.ts` (7); a browser test that a tutor question turns the try guided.
- **Not changed (noted for item 6):** Table 15 allows Level 1 AI guidance on Hard practice and no concept references on Hard; CForge still gives Hard no hints and shows the concept reference link (now counted as guided).

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 151/151 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 30/30 ✔

### Item 4b — Independent Competency Verification (Table 17, Evaluation D, R8)
- **Rule:** Demonstrated Competency is reached only by passing verification: `verificationActivities` (2) activities **unseen** when verification was offered (first opened or attempted after it), Medium or Hard with at least one Hard (**both Hard** for integrated objectives), each completed **independently** within its first `verificationMaxSubmissions` (3) evaluated submissions (identical repeats counted once), with CAR ≥ `verificationCar` (70%) over them. Decided from the log in `checkVerification` (`fold.ts`), never from the client's `context`.
- **Offered (R8):** at Applying Independently, or at once after a strong skill check (**fast track**, which can go straight to Demonstrated as Table 17 allows). The old shortcut (strong skill check + one Hard pass ⇒ Applying, `verifiedByHard`) is gone; `CompetencyRecord.verification` replaces it.
- **No refusal:** an activity with too many submissions, or any help, stops counting and another unseen one can be used, so no student is locked out. The planned E1 refusal was dropped from the contract.
- **Path (R1, R15):** Applying objectives stay on the path, last, with “Verification offered…”; only Demonstrated ones are skipped. Recommendations offer verification (Hard first, then Medium; Hard only for integrated).
- **Workspace (Table 15):** a try that can still count shows “Verification · try n of 3”; hints, tutor questions, narration and the concept reference are off; the visualizer stays (Table 15 lists it as configurable).
- **Thresholds:** new fixed `verificationActivities`, `verificationMaxSubmissions`, `verificationCar`; `hardForDemonstrated` is kept only because the teammate's P7 validation still requires it.
- **CAR condition:** with today's content every criterion is mandatory, so a pass already meets it; the check is in place for when supplementary criteria exist.
- **Learner cases re-replayed:** **A changed:** its build now takes four recommended activities (two unseen per strong objective, Hard first), and 1.1 and 1.2 end at **Demonstrated** (were Applying); independent passes 2 → 4; 1.4 is still recommended before 1.3; the description says so. **B–E:** no change in statuses or indicators (E's H1 and H2 come after M2, so they verify every technical objective as before).
- **Known limit:** until the server accepts `activity_opened`, “unseen” means “not attempted before”.
- **Tests:** `tests/verification-rule.test.ts` (5: offer and pass, seen-before, too many tries and help, identical repeats, integrated both Hard); updated fast-track and Student A tests; `e2e/verification.spec.ts`.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 156/156 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 31/31 ✔

### Item 6 — adaptive rules R4, R14 and R12 (Table 12)
- **R4, reduce instructional assistance:** a guided success that used a level 2 or 3 hint keeps the difficulty and lowers the next activity's hint maximum by one (Easy 3 → 2, Medium 2 → 1) until the next activity of that objective is completed. Reading chosen: one below the activity's usual maximum (the other reading, one below the level used, differs only for Easy after a level 2 hint; a one-line change).
- **R14, excessive hint dependency:** three guided successes among the last four in an objective → the Concept Playground experiment for it is recommended (until it is run or the next submission there) and the next activity allows Level 1 only. Integrated objectives have no playground: cap only.
- **R12, limit remediation cycles:** after `remediationCycles` (2) cycles without the reinforcement being verified → `instructor_consultation` in the decision log, the reinforcement ends and the challenge reopens; a further failure on the same sub-skill releases the remediation (stage `released`) instead of another cycle. **“Cycle” is undefined in the proposal:** one cycle = as many reinforcement or integration submissions as the reinforcement path offers (up to 6) — the team's reading, pending confirmation, like the misconception rules.
- **One cap for hints:** `hintCap()` in `queries.ts` (Hard none, verification none, R4, R14) drives the tutor, the Workspace's “Hints left”, and the in-browser services' T1, which refuses higher levels with 403; T2 refuses during verification. The tutor says why hints are limited.
- **Learner cases re-replayed:** no change (none uses hints, so R4, R14 and R12 never fire).
- **Not changed (open decision):** Table 15 allows Level 1 AI guidance on Hard practice and no concept references on Hard; CForge still gives Hard no hints and shows the concept reference (counted as guided).
- **Tests:** `tests/rules-r4-r12-r14.test.ts` (4: R4 with the T1 refusal and its end, level 1 not triggering, R14 with the playground and its end, R12 after exactly two cycles then release); `e2e/rules.spec.ts` (R4 in the tutor).

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 160/160 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 32/32 ✔

### Table 15 alignment and the reinforcement cycle (after items 4b and 6)
- **Hard practice (Table 15):** a Level 1 hint is now available (using it makes the try guided); the concept reference is hidden on Hard (the tutor link and the prerequisite links); tutor questions and voice-over stay off. A verification try stays fully unassisted. A slip after a Hard practice try now gets the Level 1 hint too; after a verification try it gets none. `hintCap` (Hard practice 1), `maxHintLevel`, the in-browser T1, the activity criteria text, and the Workspace and disclosure texts follow.
- **Reinforcement cycle and R12 (proposal Part E, steps 7–8):** a cycle is a short round of 1–3 reinforcement activities (`reinforceRoundPasses` 1 passed, help allowed, or `reinforceRoundMax` 3 attempted) followed by one check on a reinforcement activity the student has not seen, with no help (T1 and T2 refuse; the Workspace shows “Reinforcement check · no help”). A passed check reopens the challenge (R11); a failed check ends the cycle and a new round starts; two failed cycles trigger R12 (instructor flag, challenge restored, release on a further failure). Configurable and pending team confirmation. This replaces the earlier reading (a number of submissions); `reinforceSuccesses` now applies only to regression reinforcement and to marking a sub-skill developed.
- **Texts:** the header banner (“round 1: practice 0 of 1, then a check” / “check (cycle 1 of 2): …”), the quick-check result, the objective page, recommendations, the contract (§6, thresholds) and the disclosures.
- **Learner cases re-replayed after each change:** no change in statuses, difficulty, verification, remediation or indicators (no learner case uses hints, and each stops before reinforcement). The Scenario C browser test runs the new cycle end to end through the UI (round, unseen check, resume).
- **Tests:** R12 tests rewritten (a passed check after a failed cycle; two failed cycles then release; the check is unseen, has no hints and refuses tutor questions); Hard Level 1 hint (unit and browser).

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 161/161 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 33/33 ✔

### Item 8 — integrated programming challenges IC-1 to IC-5 (Table 18)
- **Content:** `src/content/challenges.ts`, 15 new Hard challenges (three per category, at least one far-transfer each), original tasks (the validator rejects a reference identical to a bank activity; the first draft of IC-2a was, and was replaced). Heap challenges carry a leak check. Ids `IC-1a` … `IC-5c`. They are **not** in `ACTIVITIES`: the 345, the 5/5/5 per objective and every count stay unchanged; `ACT` (grading lookup) includes them.
  | Category | Combines | Opens when (R10) | Challenges (transfer) |
  |---|---|---|---|
  | IC-1 | Functions and variable scope | SO 1.3, 1.4, 1.5 | Running Grade Points (near), Two Ticket Queues (near), Longest Rising Streak (far) |
  | IC-2 | Functions and pointers | SO 1.4, 3.1 (+3.3 for heap) | Nearest to the Target (near), Countdown Buffer (near, heap), Banner of Stars (far, heap) |
  | IC-3 | Functions and parameter passing | SO 1.4, 2.1, 2.2 | Thermostat Nudge (near), Split the Bill (near), Stopwatch Laps (far) |
  | IC-4 | Pointers and parameter passing | SO 3.2, 2.2, 2.4 | Rotate the Rota (near), Clamp the Sensors (near), Close the Gaps (far) |
  | IC-5 | Functions, pointers, parameter passing | SO 1.4, 1.5, 3.1, 3.3, 2.2, 2.4 (2.7 recommended) | Stock Room Setup (near), Low-Stock Report (near), Growing Catalogue (far, realloc) |
- **Tags:** a challenge may use the sub-skills of every objective it combines and their prerequisites (`allowedFor` in `tagging.ts`, also used by divergence and the validator); IC-5 also uses SO 2.3 (its example names const read-only reports) without requiring it.
- **Catalog:** `challenges` and `challengeCategories`, apart from `activities`. The engine keeps challenges out of `byObjective`, the totals and the reinforcement pools.
- **Rules:** R10 lock (with its reason), shared with the server's lock check. A challenge never changes an objective's status, difficulty, regression or verification, and SCR/CAR leave it out. **Completed** = passed independently (my reading: challenges follow Hard practice, so a Level 1 hint is allowed and makes the try guided). Failures go through the same signature and quick-check path: every combined competency counts as a prerequisite, so only the weak one is revisited (the contextual pool is the anchor objective's). After a slip, another challenge of the same category is recommended. Challenges are recommended once every unlocked objective is demonstrated; the Integrated page lists them as soon as they open.
- **UI:** Integrated → “Integrated programming challenges” (per category: what opens it, the example, three challenges with transfer and state); the Workspace labels a challenge and hides the objective status.
- **Also fixed:** the Hard requirement text still said “No hints…”; it now says a Level 1 hint only (Table 15).
- **Answers:** `check:bundle` now also covers the challenges (448 answer lines; without the build-time guard it finds all 448). `export:content` includes them (public DTOs, and server answers under `challenges`).
- **Learner cases re-replayed:** no change in statuses, indicators or recommendations. Challenges open: A and B none; C and D IC-1 (three) and IC-2a; E all 15.
- **Pending instructor review:** the challenges themselves, their tags and their near/far transfer labels.
- **Tests:** `tests/challenges.test.ts` (4: catalog and counts, R10, no status change, failure attribution with slip → another challenge of the category); `e2e/challenges.spec.ts`; screenshots `docs/ui/v2-challenges/`.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 165/165 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 34/34 ✔

### Item 8 — review changes
- **Part E, step 6:** a remediation started from a challenge now reinforces the objective the quick check confirmed (for example SO 2.2 for a write-through-pointer failure in IC-3a), with that objective's own activities; the integration practice uses the same pool. The objective a challenge is listed under (its anchor, e.g. SO 2.8 for IC-3) is for display only. Misconception records from a challenge go to the diagnosed sub-skill's objective. One change point: `practicePool` (`adaptive/content.ts`). Test in `tests/challenges.test.ts` (it fails on the old code).
- **IC-5 and Table 18:** SO 2.3 (const) and SO 2.5 (structs) are not required to open IC-5, so nothing in IC-5 checks them any more: the const concept check and the 2.3/2.5 tags are gone (and the `alsoUses` field with them). Each IC-5 task says “Recommended, not checked: take read-only data as const Item * and pass records by pointer.” The mismatch between Table 18's IC-5 eligibility and its example (const read-only reports, struct records) is listed for the team on the shared page.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 166/166 ✔ · content validator 0 problems ✔ · API bundle check ✔ · Playwright 34/34 ✔

### Full implementation: server only (2026-12-01)
- **The app needs the CForge server.** The in-browser services, the env switch between them and the single-file build are gone (`vite-plugin-singlefile` and `cross-env` uninstalled). `VITE_API_BASE_URL` is required; without it the app stops with a setup message. Every student verifies their email.
- **Connection screen:** if the server cannot be reached at start, the app says “Can't connect to the CForge server. Check your connection and try again.” with a Retry button. An expired session (401) still signs out; no connection no longer does.
- **Removed from the app:** the learner-case launcher in Settings, the account badges and notes, and the mode labels on the sign-in page, header and tutor.
- **Tutor:** every hint and answer is labelled by source: “AI-generated” or “Rule-based” (a missing `source` counts as rules). The tab reads “Tutor”.
- **Limits page:** renamed “How CForge works and its limits” (`src/pages/HowCForgeWorks.tsx`, `docs/HOW_CFORGE_WORKS.md`).
- **Contract:** `StudentDTO` and `RegisterRequest` no longer carry `demo`; the frontend no longer reads the tutor's `simulated` field.
- **Tests:** a test-only reference server (`tests/support/reference-server`) and the scripted learner cases A–E (`tests/support/learner-cases.ts`, proposal Table 56, RQ4c) replace the in-browser services in the tests. The browser tests' backend (`e2e/testBackend.ts`) answers auth itself and forwards the rest to the reference server; every browser test signs up and verifies through it. `tests/user-text.test.ts` fails if user-facing text uses the words the rule bans (listed in the test).
- **Server-only files** stay in the repository, outside the app bundle (list in `FRONTEND_ARCHITECTURE.md`).
- **Docs:** README “Run with the backend” (env var, ports, CORS origin); history entries in this log reworded to name the removed in-browser mode.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 164/164 ✔ · content validator 0 problems ✔ · app bundle check ✔ · Playwright 34/34 ✔
