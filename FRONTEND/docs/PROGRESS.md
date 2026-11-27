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

**For the backend team: `docs/API_CONTRACT.md` is a draft, to be agreed with the backend team.** One open decision is where grading runs in API mode. In the frontend, grading is defined by `src/engine/c` and `src/engine/grading`. The options, in no particular order:
- **(a)** keep grading in the browser for the prototype;
- **(b)** the backend calls a separate grading service;
- **(c)** the backend team re-implements grading.

The trade-offs are listed in the contract (§0). The decision belongs to the backend team. `npm run export:content` exports the content for any option.

**What changed**
- **Folders:** moved to the §3 layout with `git mv`, so history is kept: `app/`, `pages/`, `components/`, `engine/c`, `engine/grading`, `adaptive/`, `content/`, `services/{api,mock}`, `state/`.
- **API contract:** `src/services/api/types.ts` holds every DTO, and `docs/API_CONTRACT.md` lists 17 endpoints with screens, status codes, visibility tiers, assistance rules and the diagnosis order.
- **Services:**
  - Auth, Content, Progress, Evaluation and Tutor each have a Mock implementation (localStorage, via a `KeyValueStore`) and an Api implementation (fetch + JWT).
  - `VITE_API_MODE` chooses between them.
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
- **Docs:** `API_CONTRACT.md`, `FRONTEND_ARCHITECTURE.md`, `SIMULATED_FEATURES.md`.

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
- Demo scenarios are disabled until Phase 7.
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
- **Structured trace events**, collected on every run, even without snapshots: `call` (arguments), `ret` (value), `write` (target, owner, via `direct`/`pointer`/`init`), `out`, `heap` (malloc/calloc/realloc/free) and `input`. Pointer values are recorded by what they point to (`&score`), not by simulated address, so a student's run and the reference run can be compared step by step. Phase 4 uses this for trace-divergence diagnosis.
- **Tests:** the print-only smoke script `scripts/t1.ts` is replaced by `tests/interpreter.test.ts`, with 21 tests covering execution, snapshots, compile diagnostics, runtime faults, warnings, `scanf`/`getchar` and trace events.
- **Disclosures** (in-app and `SIMULATED_FEATURES.md`) are updated: input is supported from prepared stdin; there is no interactive keyboard.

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
  - lab demos that exist.
- **Disclosures:** tags are rule-inferred and hints are generated; both need instructor review.

**Checks:** typecheck ✔ · lint 0 errors ✔ · Vitest 37/37 ✔ (including the validator as a test) · content validator 0 problems ✔ · build ✔ · Playwright 3/3 ✔

**Known issues / left for later**
- Per-test tags differ within an activity in only 28 activities. In most activities the tests share the activity's tags, so the test signal (§8.2) singles out a sub-skill mainly when tests are single-tagged or tagged differently. Trace divergence (Phase 4) covers the rest.
- Hand-authored per-activity hints are still missing; the generated ones are used.
