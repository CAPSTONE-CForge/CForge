# CForge Frontend Architecture

React 19 + TypeScript + Vite + Tailwind, with CodeMirror 6 for the editor. Hash routing. A small `useSyncExternalStore` store. Vitest and Playwright for tests. Node 24 LTS (`.nvmrc`).

## Layers

```
src/
  app/            App shell: boot, sign-in gating, routes, sidebar, remediation banner
  pages/          Dashboard, LearningPath, Module (+Objective), Workspace, Diagnostic, QuickCheck,
                  Labs, Integrated, Analytics, Settings, Auth, Simulated (disclosure)
  components/     primitives, Editor (CodeMirror), Visualizer, Tutor, DiagItems (interactive items), confirm dialog
  engine/c/       C-subset interpreter with memory snapshots (DOM-free)
  engine/grading/ grade() (no-reveal EvaluationDTO), diagnose() (sub-skill signals), gradeItem(), harness
  adaptive/       PURE adaptive engine: buildModel(events, content, thresholds) + queries
  content/        objectives, sub-skills, error patterns, activity bank (DSL), items, labs, catalog builder
  services/       interfaces + api (fetch, JWT) + storage (session token, offline outbox)
  state/          client store (session, catalog, events, drafts, settings, derived model)
```

### Rules the code follows

1. **Components never touch `localStorage` or `fetch`.** They call the store, and the store calls the services. Only `services/storage.ts` touches storage, and only `services/api/client.ts` calls `fetch`.
2. **One pure adaptive module.**
   - Inputs: the event log, the content index and the thresholds. Output: the `LearnerModel`, which holds statuses, recommended difficulty, remediation stage, decisions with reasons, and sub-skill records.
   - It imports nothing from React, storage or the content bank, so the backend can run the same code.
3. **The event log is the source of truth.** Progress is never mutated in place; every status is recomputed from events. This makes the following straightforward:
   - Reset Progress, which deletes the events;
   - test scenarios, which replay real submissions;
   - analytics, which come only from real interactions;
   - backend parity, since the backend can replay the same log.
4. **A single write path for attempts.** `EvaluationService.evaluate` grades *and* records the attempt on the server, so the client never posts its own pass/fail.
5. **Reference solutions stay out of the main bundle.**
   - The app never imports `content/server.ts`, which holds the bank, answers and graders; only the tests' in-memory server and `scripts/export-content.ts` do.
   - `npm run check:bundle` (part of `npm run check`) builds the app and fails if any line of a reference solution or hidden test appears in the JavaScript.

## Data flow for one submission

```
Workspace ──submit()──▶ store ──activityAccess()──▶ context (practice / verification / remediation / integration / resume)
                          │
                          └─▶ EvaluationService.evaluate({activityId, submission, context, remediationId})
                                 POST /api/v1/evaluations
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

The in-memory test server also refuses grading for a locked activity (`403`, contract E1), the same requirement the backend must meet.

**When a remediation opens.** A failure is traced to a prerequisite sub-skill (or the sub-skill it is founded on). Then:
- **Prerequisite not yet at Applying Independently:** the quick check opens at once.
- **Prerequisite already applied:** the first occurrence is treated as a mistake in the current objective. If the same suspected sub-skill recurs within the next 2 attempts on that objective, the quick check opens; otherwise the watch expires.

## Tests and test scenarios (tests/support)

`memoryServices.ts` is an in-memory stand-in for the backend that follows the API contract; unit tests call it directly and e2e tests serve it to the browser (`e2e/memoryApi.ts`). `scenarios.ts` defines A–E: a student's history built by replaying real submissions through the grader and the engine:
- reference solutions, via `replay.ts`, which turns an activity's answer into a submission;
- skill-check answers;
- deliberate mistakes.

No status is set directly.

## Performance

Pages that use CodeMirror (Workspace, Labs, Diagnostic, Quick check) are lazy-loaded. The content with reference solutions (`content/server.ts`) is not part of the app bundle.

## Switching to the backend

Set `VITE_API_BASE_URL` in `.env`. The contract is in `docs/API_CONTRACT.md`.
