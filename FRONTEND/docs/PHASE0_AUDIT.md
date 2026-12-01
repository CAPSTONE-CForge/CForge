# Phase 0 — Prototype audit

Date: 2026-11-28 · Branch: `CARCUEVA_BRANCH` · Scope: `FRONTEND/` (the unzipped `cforge-frontend` prototype)

This audit compares the prototype with the CForge frontend brief (sections referred to as §1–§18). It records what to keep, what to refactor and what is missing. It does not change any code.

## 1. What was checked

| Check | Result |
|---|---|
| Files read | All 41 source files, config, README, scripts, `docs/supabase-schema.sql`. The 345-activity bank was sampled by hand and analysed with a script. |
| Type-check (`tsc -b`, TypeScript 7.0.2) | Passes, 0 errors |
| Lint (`oxlint`) | 0 errors, 19 warnings (React hook/refresh warnings) |
| Content validator (`npm run validate:bank`) | 345 activities, 15 per objective (5/5/5), **0 failures**. Two "STARTER ALREADY PASSES" lines (3.3-E3, 3.5-M3) are false positives: the validator skips the no-leak check, and the real grader fails both starters. |
| Interpreter smoke test (`scripts/t1.ts`) | All 14 programs give the expected result or diagnostic |
| Production build (`vite build`) | Works. One 1.17 MB JS chunk that contains every reference solution. |
| Scenario C through the real grader (`int old = update(score);` in 2.2-E1) | `E_ARG_NOT_ADDRESS` → misconception `M_ADDR_MISSING` → root objective 3.1 ✔ |
| Scenario D through the real grader (`update(&score);`) | `W_UNUSED_RETURN` + `E_UNDECLARED` → `M_RET_IGNORED` → root objective 1.4 ✔ |
| Trace no-reveal check | A wrong prediction returns the full expected output ✘ (see §11 below) |
| New-student state (`freshState()` run through the engine) | 0 demonstrated, 0/345 completed, progress 0, every objective Not Assessed. Only 1.1 is unlocked; Functions is open and Pointers and Parameter Passing are locked. `lockReason` names the exact prerequisites (for example 2.1 → "Needs SO 1.4, SO 1.5, SO 3.1"). ✔ The Dashboard module row is the exception (see section I). |
| Secrets scan | None found |
| Automated tests (Vitest / Playwright) | None exist |

## 2. Keep (solid, reuse as the base)

- **C interpreter** (`src/engine/c/`, about 2,000 lines). It really executes code, models stack, heap, globals and string literals with addresses, and produces per-step snapshots with narration. It detects NULL, uninitialized and dangling pointers, use-after-free, double free, out-of-bounds access, leaks, stack overflow and infinite loops. Its diagnostic codes such as `E_ARG_NOT_ADDRESS`, `E_INT_TO_PTR`, `W_UNUSED_RETURN`, `E_NO_PROTOTYPE`, `E_SCOPE` and `E_CONST_ASSIGN` already map the cases listed in §8.1.
- **Activity bank** (`src/data/bank/`): 345 activities built from a compact DSL (`src/data/dsl.ts`). They are distinct scenarios, all with passing reference solutions, and 305 hidden tests in total.
- **Objectives** (`src/data/objectives.ts`): the numbering, titles, integrated/technical split, what/why/next text and three hint levels per objective. **The prerequisite graph matches §4.3 exactly**, all 23 edges.
- **Misconception catalogue** (`src/engine/misconceptions.ts`): 38 misconceptions, each with a root objective, an explanation and a guiding question. This is the natural starting point for the §4.2 sub-skill catalogue.
- **Labs** (`src/data/labs.ts`): 15 experiments that cover every topic listed in §13, with "learn by breaking" toggles. They count only as formative work.
- **UI pieces**: the visualizer (frames, heap, pointer arrows that turn dashed red when invalid, controls, transcript), the CodeMirror editor, the in-page confirm dialog, the primitives, and dark mode.
- **Already matching the brief**: the new-student counts and statuses (verified by running, see section 1), per-objective lock reasons, editable thresholds labelled provisional, Reset Progress through the in-page dialog, and hash routing.

> **The prototype's own claims overstate some features.** Its `README.md` table marks cross-module remediation as "Implemented", although it can be skipped (section A). The README and the header of the earlier learner-case file in `src/state` (since removed) say the learner cases replay submissions through the engine, but they feed made-up evaluations (section D). This audit supersedes those claims. They will be rewritten in Phase 7 (§16).

## 3. Gaps against the brief (ordered by importance to the adviser's direction)

### A. Remediation is not enforced (§1 rule 5, §9) — critical
- The quick check can be skipped: `src/pages/Diagnostic.tsx:176` ("Skip the check and return to my challenge" calls `dismissRemediation`).
- After a confirmed weakness, the student can keep working on the original challenge: `src/pages/Workspace.tsx:202` ("Keep working here first"). The original challenge is not read-only and can still be submitted.
- Objectives that depend on the weak objective stay unlocked, and navigation and the dashboard keep offering everything. `isUnlocked` only adds an override for the root objective (`src/adaptive/engine.ts:55`).
- The quick check reuses a diagnostic item the student may already have answered. A confirmed slip doesn't actually open the Level 1 hint; the page only tells the student to use it.
- When a resumed challenge fails, the engine logs a message but gives no integration-focused practice.

### B. Diagnosis stops at objective level, not sub-skill level (§4.2, §8) — critical
- There is no sub-skill catalogue. Remediation targets an objective (`root: SOId`) and counts any independent success on that objective, not on the weak sub-skill.
- Tests and concept checks carry no sub-skill tags, and there is no `skillsUsed` on activities. 271 of the 345 activities have no concept checks at all.
- Trace-divergence diagnosis (§8.4) doesn't exist. Snapshots hold narration strings, not structured events that could be compared.
- Signature-mismatch detection exists (`src/engine/grade.ts:63–69`, harness-line check). There is also a heuristic that counts `*` characters (`grade.ts:95–103`). It will be kept and tagged with sub-skills.
- There is no explicit "could not identify a specific sub-skill" result.

### C. Feedback reveals answers (§11) — critical
- `evaluateTrace` returns the expected output (`src/engine/grade.ts:123`), and the workspace shows it after a wrong prediction (`Workspace.tsx:226–231`).
- After any trace check, including a wrong one, the visualizer and Run unlock (`Workspace.tsx:142`, `:177`).
- The Level 2 hint quotes the expected output of a failed visible test (`src/ui/Tutor.tsx:28`). On a trace task that is the whole answer.
- Two §11 trace rules don't exist:
  - Using the visualizer before passing should make the attempt **guided**.
  - Once the answer has been revealed, independent credit should need a **different** trace activity for the same sub-skill.
- Wrong predictions aren't marked line by line or mapped to a sub-skill. The trace only records an overall accuracy.
- Every failed visible test shows its full expected output, not just the first mismatching line.
- Reference solutions are compiled into the bundle (accepted for the in-browser mode, since removed, and to be disclosed; the server must keep them).

### D. Adaptive engine is not pure (§3, §7) — high
- `src/adaptive/engine.ts` imports the store and the content bank and mutates state. Competency data is split between the attempt log and mutable records (`recDiff`, `reinforceTs`, `diagStrong`).
- A single response can change a status (§7.3, "no single response"):
  - One pass moves Not Assessed → Developing (`engine.ts:34`).
  - One answered diagnostic item can set Needs Development: either the only item on a one-item objective, or one wrong answer plus one skip on a two-item objective (`engine.ts:35`, the `correct === 0 && skipped < total` check).
- **Learner cases use made-up evaluations** (the earlier learner-case file in `src/state`, line 11). They pass `passed: true/false` plus hand-picked misconception ids through `recordAttempt`, not real code through the grader, so §14 is only partly met. Scenarios C, D and E end with a real draft for the student to submit, which does go through the real grader.

### E. Diagnostic coverage (§6) — high
- There are 27 items. 3.3, 3.4, 3.5, 2.3, 2.4, 2.5 and 2.6 each have **only 1 item** (the rule is ≥2).
- The item types are build, order, memory, arrow and repair. **params** (drag arguments into parameters) and **mini-task** (tiny function body) are missing.
- Items are tagged with misconceptions, not sub-skills.

### F. Content schema (§4.4) — high
- Missing fields: `skillsUsed`, per-test sub-skill tags, per-activity hints (only objective-level hints exist), constraints and expected behaviour as separate fields, sample input/output, and evaluation criteria.
- Kinds are `code` (234), `fix` (74) and `trace` (37). There are **no `build` or `memory` activities**.
- All **75 program-mode activities have exactly one test**, because the interpreter has no `scanf`/stdin (`src/engine/c/interpreter.ts:968`). §4.4 asks for multiple test cases.
- The 3.3 title is shortened ("…Deallocation" without "using malloc() and free()").

### G. Service layer, auth, API contract (§3, §5) — high
- `src/services/storage.ts` has a single `save(state)` method and a `RestAdapter` sketch. `src/state/store.ts:106` reads localStorage directly.
- There are no `AuthService`, `ContentService`, `ProgressService`, `EvaluationService` or `TutorService`, no env switch, no `.env.example`, no registration or login pages, and no `docs/API_CONTRACT.md`.
- `docs/supabase-schema.sql` is **database code**, which is outside the frontend's scope (§0).

### H. Workspace and scaffolding (§10, §12) — medium
- A score is shown: "x/y criteria met" (`Workspace.tsx:187`) and "Test results (n/m)".
- There is no top skill bar (sub-skills, assistance level, hints remaining, independent/guided indicator). Test results aren't grouped by sub-skill.
- Hard activities:
  - Trace tasks always allow 2 hint levels, whatever their difficulty (`Tutor.tsx:11`).
  - Quick questions and voiceover stay available.
  - Agreed rule: no hints, no voiceover and no quick questions while working; only the sub-skill diagnosis after a failed submission.
- Easy code tasks don't start with a prediction.
- Labels to change: the tutor tab must say its text is rule-based, and "Which concept should I revisit?" → "Which skill should I revisit?".
- The voiceover reads step narration. It isn't separately synced to pointer moves or error locations beyond what the narration says.

### I. Pages (§13, §15) — medium
- On the Dashboard, a locked module row says only "🔒 locked until prerequisites are demonstrated" (`src/pages/Dashboard.tsx:82`). §5 requires the exact missing prerequisites, which the objective pages already show.
- Percentages such as "Overall skill development" and "Progress by module" have no "not a validated measure" caveat.
- During remediation, the dashboard and navigation don't restrict the student to the reinforcement path.
- The Integrated Challenges page doesn't list the sub-skills each objective combines (only its prerequisite objectives).
- The modal has no focus trap. Touch-target sizes haven't been checked yet.

### J. Tooling and hygiene (§2, §17) — medium
- No Vitest or Playwright. `scripts/t1.ts` is a print-only smoke script.
- `.gitignore` doesn't exclude `.env`. There's no `.nvmrc` (Node 24 LTS was agreed).
- `build:single` uses `SINGLE=1 vite build`, which fails on Windows shells.
- There are 19 lint warnings.
- The single bundle is 1.17 MB. The grading data should be split into a lazy-loaded file.
- Lint uses `oxlint`, not ESLint. I recommend keeping it: it's already configured and fast.

### Known interpreter limitations (to disclose in `HOW_CFORGE_WORKS.md`)
- Type errors such as `E_ARG_NOT_ADDRESS` are raised **while running**, so they're only caught on executed paths. When one fires, the output and snapshots up to that point are discarded (`interpreter.ts:554`).
- Unsupported: `scanf`, `enum`, `union`, `goto`, function-like macros, variable-length arrays, files, multiple translation units.

## 4. Re-sequenced plan with the prototype in place

| Phase | Work |
|---|---|
| 1. Architecture | Five service interfaces with in-browser and Api implementations behind an env switch; the store fed by services; auth pages; `docs/API_CONTRACT.md` + `FRONTEND_ARCHITECTURE.md`; `.nvmrc`, `.env.example`, `.gitignore`; Vitest setup |
| 2. Interpreter | Structured trace events for divergence; `scanf` + stdin test inputs; port `t1.ts` to Vitest; split grading data into a lazy-loaded file |
| 3. Content | Sub-skill catalogue (from the misconception catalogue); sub-skill tags on all tests and checks; `skillsUsed`; per-activity hints and fields; multiple tests for program-mode activities; diagnostic items for the 7 under-covered objectives plus the params and mini-task types; validator extended (tags present, ≥2 diagnostic items per sub-topic, no-leak check in the starter test) |
| 4. Adaptive engine | Pure fold over the event log; sub-skill diagnosis (5 signals); strict remediation (no skipping, original challenge locked, dependents locked, banner, resume with saved code, integration practice); no-single-response rule |
| 5. Workspace | Skill bar, no score, results grouped by sub-skill, no-reveal feedback, Hard restrictions, predict-first on Easy tasks |
| 6. Pages | Caveats, restricted navigation during remediation, sub-skills on Integrated, accessibility pass |
| 7. Learner cases and docs | Cases A–E replay **real code** through the grader and engine; Playwright end-to-end tests; README; `HOW_CFORGE_WORKS.md` |

## 5. Decisions needed before Phase 1

1. **Baseline commit.** Commit the prototype exactly as unzipped (plus this audit) as the first commit, so every later change shows as a diff against the original.
2. **`docs/supabase-schema.sql`.** It's database code, which is outside the frontend's scope. Remove it from `FRONTEND/` and hand it to the backend team, or keep it marked "reference only". If it should never appear in the branch history, decide before baseline commit 1.
3. **`build` and `memory` activity kinds.** Re-kind some existing Easy activities (the total stays at 345) or add them as new kinds in another way. Either way, the workspace needs a new widget for each kind; the diagnostic's build and memory widgets can be reused.
4. **Program-mode tests.** Add `scanf`/stdin to the interpreter so the 75 program-mode activities get several tests, or convert those activities to function mode.
