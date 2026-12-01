# CForge Frontend Architecture

React 19 + TypeScript + Vite + Tailwind, with CodeMirror 6 for the editor. Hash routing. A small `useSyncExternalStore` store. Vitest and Playwright for tests. Node 24 LTS (`.nvmrc`).

## Layers

```
src/
  app/            App shell: boot, sign-in gating, routes, sidebar, remediation banner
  pages/          Dashboard, LearningPath, Module (+Objective), Workspace, Diagnostic, QuickCheck,
                  Labs, Integrated, Analytics, Settings, Auth, HowCForgeWorks (limits)
  components/     primitives, Editor (CodeMirror), Visualizer, Tutor, DiagItems (interactive items), confirm dialog
  engine/c/       C-subset interpreter with memory snapshots (DOM-free)
  engine/grading/ grade() (no-reveal EvaluationDTO), diagnose() (sub-skill signals), gradeItem(), harness
  adaptive/       PURE adaptive engine: buildModel(events, content, thresholds) + queries
  content/        objectives, sub-skills, error patterns, activity bank (DSL), items, labs, catalog builder
  services/       interfaces + api (fetch, JWT); storage.ts (sign-in token, offline outbox)
  state/          client store (session, catalog, events, drafts, settings, derived model)
```

Tests only (never part of the app):

```
tests/support/reference-server/   in-memory server that follows API_CONTRACT.md (real grader, lock check, event log)
tests/support/learner-cases.ts    scripted learner cases A–E (proposal Table 56, RQ4c), built by replaying real submissions
e2e/testBackend.ts                the browser tests' backend: auth and verification itself, everything else via the reference server
```

### Rules the code follows

1. **Components never touch `localStorage` or `fetch`.** They call the store, and the store calls the services. Only `services/storage.ts` touches storage (through `services/outbox.ts` and the token store), and only `services/api/client.ts` calls `fetch`.
2. **One pure adaptive module.**
   - Inputs: the event log, the content index and the thresholds. Output: the `LearnerModel`, which holds statuses, recommended difficulty, remediation stage, decisions with reasons, and sub-skill records.
   - It imports nothing from React, storage or the content bank, so the backend can run the same code.
3. **The event log is the source of truth.** Progress is never mutated in place; every status is recomputed from events. This makes the following straightforward:
   - Reset Progress, which deletes the events;
   - the scripted learner cases, which replay real submissions;
   - analytics, which come only from real interactions;
   - backend parity, since the backend can replay the same log.
4. **A single write path for attempts.** `EvaluationService.evaluate` grades *and* records the attempt on the server, so the client never posts its own pass/fail.
5. **Answers never reach the browser.**
   - The app never imports the server-only files below; the build leaves them out.
   - `npm run check:bundle` (part of `npm run check`) builds the app and fails if any line of a reference solution or hidden test appears in the JavaScript.

### Server-only files

Kept in this repository for the backend team (and used by the tests), but **not in the app bundle** (checked with a source-map build: none of these files appears in it):

| Folder | Files |
|---|---|
| `src/content/` | `server.ts`, `bank/` (`index.ts`, `functions.ts`, `pointers.ts`, `params.ts`, `conversions.ts`), `catalog.ts`, `challenges.ts`, `items.ts`, `diagnostic.ts`, `quickchecks.ts`, `dsl.ts`, `tagging.ts`, `misconceptions.ts`, `subskills.ts`, `objectives.ts` (the app imports only its types) |
| `src/engine/grading/` | `evaluate.ts`, `diagnose.ts`, `divergence.ts`, `items.ts` |
| `src/services/` | `mock/tutorRules.ts` (the rule-based tutor), `assistance.ts`, `submissions.ts` |

Shared by the app and the server: `src/adaptive/`, `src/engine/c/`, `src/engine/grading/harness.ts`, `src/content/labs.ts`, `src/services/api/types.ts`, `src/services/errors.ts`.

## Data flow for one submission

```
Workspace ──submit()──▶ store ──activityAccess()──▶ context (practice / verification / remediation / integration / resume)
                          │
                          └─▶ EvaluationService.evaluate({activityId, submission, context, remediationId})
                                 POST /api/v1/evaluations (graded on the server)
                                 → EvaluationDTO (no-reveal) + attempt event appended
                          ◀── events += attempt ──▶ buildModel(events) ──▶ new decisions shown with their reasons
```

## Adaptive engine (src/adaptive)

| File | Responsibility |
|---|---|
| `types.ts` | `EngineContent`, `LearnerModel`, `CompetencyRecord`, `SubSkillRecord`, `Remediation`, `Decision`, `Recommendation` |
| `content.ts` | `indexContent(catalog)`: prerequisite closure, sub-skills per activity |
| `fold.ts` | `buildModel()`: statuses, difficulty, regression, remediation stages, decisions |
| `queries.ts` | `isUnlocked`, `lockReason`, `activityAccess`, `reinforcementPath`, `integrationPath`, `recommend`, `learningPath`, `overall`, `indicators` |

Remediation stages: `confirm` (quick check) → `reinforce` → `resume` → `done`. The other paths are:
- **slip:** the quick check passed, so the student stays on the challenge with a Level 1 hint;
- **integration:** the resumed challenge failed, so integration practice comes next and then the challenge reopens;
- **superseded:** the resumed challenge failed on a different sub-skill, so a new remediation opens.

While a remediation is active:
- only its activities are open; practice already finished stays viewable, read-only;
- the original challenge is read-only;
- objectives that depend on the weak objective are locked.

The server must refuse grading for a locked activity (`403`, contract E1); the test reference server does the same.

**When a remediation opens.** A failure is traced to a prerequisite sub-skill (or the sub-skill it is founded on). Then:
- **Prerequisite not yet at Applying Independently:** the quick check opens at once.
- **Prerequisite already applied:** the first occurrence is treated as a mistake in the current objective. If the same suspected sub-skill recurs within the next 2 attempts on that objective, the quick check opens; otherwise the watch expires.

## Scripted learner cases (tests/support)

`learner-cases.ts` defines A–E for technical validation (proposal Table 56, RQ4c). Each history is built by replaying real submissions through the reference server, which calls the grader and the engine:
- reference solutions, via `replay.ts`, which turns an activity's answer into a submission;
- skill-check answers;
- deliberate mistakes.

No status is set directly. `tests/learner-cases.test.ts` checks the engine's decisions for each case; the browser tests seed a case with `startCase()` (`e2e/util.ts`).

## Performance

Pages that use CodeMirror (Workspace, Labs, Diagnostic, Quick check) are lazy-loaded. The content with reference solutions is not part of the app (see Server-only files).

## Connecting to the backend

Set `VITE_API_BASE_URL` in `.env` (see the README, "Run with the backend"). The contract is in `docs/API_CONTRACT.md`.
