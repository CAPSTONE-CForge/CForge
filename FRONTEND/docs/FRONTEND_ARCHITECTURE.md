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
  services/       interfaces + mock (localStorage) + api (fetch, JWT) — chosen by VITE_API_MODE
  state/          client store (session, catalog, events, drafts, settings, derived model)
```

### Rules the code follows

1. **Components never touch `localStorage` or `fetch`.** They call the store, and the store calls the services. Only `services/mock/db.ts` touches storage, and only `services/api/client.ts` calls `fetch`.
2. **One pure adaptive module.**
   - Inputs: the event log, the content index and the thresholds. Output: the `LearnerModel`, which holds statuses, recommended difficulty, remediation stage, decisions with reasons, and sub-skill records.
   - It imports nothing from React, storage or the content bank, so the backend can run the same code.
3. **The event log is the source of truth.** Progress is never mutated in place; every status is recomputed from events. This makes the following straightforward:
   - Reset Progress, which deletes the events;
   - demo scenarios, which replay real submissions;
   - analytics, which come only from real interactions;
   - backend parity, since the backend can replay the same log.
4. **A single write path for attempts.** `EvaluationService.evaluate` grades *and* records the attempt (mock and API alike), so the client never posts its own pass/fail.
5. **Reference solutions stay out of the main bundle.**
   - In mock mode, `content/server.ts`, which holds the bank, answers and graders, is a lazily loaded chunk used only by the mock services.
   - In API mode the app never imports it.

## Data flow for one submission

```
Workspace ──submit()──▶ store ──activityAccess()──▶ context (practice / verification / remediation / integration / resume)
                          │
                          └─▶ EvaluationService.evaluate({activityId, submission, context, remediationId})
                                 mock: grade() in the browser   api: POST /api/v1/evaluations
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
- only its activities are open;
- the original challenge is read-only;
- objectives that depend on the weak objective are locked.

## Switching to the backend

Set `VITE_API_MODE=api` and `VITE_API_BASE_URL` in `.env`. Everything else is the same. The contract is in `docs/API_CONTRACT.md`.
