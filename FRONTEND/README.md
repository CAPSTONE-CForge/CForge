# CForge — Frontend

**CForge: An Adaptive and Progressive C Programming Skill Development System** (IT332 capstone, CIT-U).

Students build practical C skills in **Functions → Pointers → Parameter Passing → Integrated challenges**. Here is how CForge works:
- It starts from what each student already knows and skips skills they have already demonstrated.
- It traces a failure to the exact weak **sub-skill**, confirms it with a short quick check, and reinforces only that sub-skill.
- It keeps progress locked until that sub-skill is developed, then brings the student back to the original challenge.

This folder is the **frontend only**. The Spring Boot backend and the Supabase database are built by other team members. The interface between them is [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md), a **draft to be agreed with the backend team**.

## Setup

```bash
nvm use            # Node 24 LTS (.nvmrc)
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | development server |
| `npm run build` | type-check + production build in `dist/` |
| `npm run check` | type-check, lint, unit tests, content validator, answer check of the built app (run before every commit) |
| `npm test` | Vitest unit tests (engine, grading, adaptive rules, services) |
| `npm run test:e2e` | Playwright end-to-end tests (first run: `npx playwright install chromium`) |
| `npm run validate:content` | runs every reference solution through the interpreter and checks the bank |
| `npm run export:content` | writes `export/` JSON for the backend (public catalogue + server-only content) |

## Run with the backend

CForge needs the CForge server (the team's Spring Boot backend) for accounts, progress, checking answers and the tutor. Without it, the app shows "Can't connect to the CForge server" with a **Retry** button.

1. Start the backend as its own README describes. Its defaults: the API on `http://localhost:8080`, its grading service on `127.0.0.1:8081`.
2. On the backend, allow this frontend's address: `CFORGE_CORS_ORIGIN=http://localhost:5173` and `CFORGE_FRONTEND_URL=http://localhost:5173` (used in the links of verification and password-reset emails). The emails need the backend's SMTP settings.
3. Copy `.env.example` to `.env` (never commit `.env`) and set the server address, without `/api/v1`:

   ```
   VITE_API_BASE_URL=http://localhost:8080
   ```

4. Start the frontend on the port the backend allows:

   ```bash
   npx vite --port 5173 --strictPort
   ```

If `VITE_API_BASE_URL` is missing, the app stops with a setup message. Components never call `localStorage` or `fetch`. Everything goes through `src/services` (Auth, Content, Progress, Evaluation and Tutor, over HTTP in `src/services/api`); the browser keeps only the sign-in token and work typed while offline (`src/services/storage.ts`, `src/services/outbox.ts`).

## Structure

See [`docs/FRONTEND_ARCHITECTURE.md`](docs/FRONTEND_ARCHITECTURE.md). In short:

| Folder | Contents |
|---|---|
| `src/engine/c` | the C interpreter |
| `src/engine/grading` | grading and sub-skill diagnosis |
| `src/adaptive` | the pure adaptive engine |
| `src/content` | objectives, sub-skills, the 345 activities, items, labs |
| `src/services` | the services that talk to the server |
| `src/pages`, `src/components` | the UI |

## How CForge works and its limits

See [`docs/HOW_CFORGE_WORKS.md`](docs/HOW_CFORGE_WORKS.md), which is also in the app under Profile and Settings. In brief:
- **Running C code** uses CForge's own interpreter: a teaching subset, with memory addresses chosen for teaching.
- **The tutor** labels every answer: “AI-generated” (a language model, can be wrong) or “Rule-based”.
- **The thresholds** are provisional.
- **The content** needs instructor review.

## Tests

| Suite | What it checks |
|---|---|
| `npm test` (Vitest) | Interpreter; grading and the five diagnosis signals; no-reveal rules; status, difficulty, unlocking, escalation and remediation rules; scripted learner cases A–E; the content validator (all 345 reference solutions) |
| `npm run test:e2e` (Playwright, Chromium) | New-student state; Workspace; predict-first; trace and memory visualizer locks; diagnostic → personalized path; learner case C full loop and its slip branch; cases D and E; verification; offline work and the connection screen; reset progress |

The tests do not need the backend. `tests/support/reference-server` is a test-only, in-memory server that follows `docs/API_CONTRACT.md`; the browser tests reach it through `e2e/testBackend.ts`. `tests/support/learner-cases.ts` holds the scripted learner cases A–E used for technical validation (proposal Table 56, RQ4c): each history is built by replaying real submissions through the grader and the adaptive engine.

| Case | What it checks |
|---|---|
| A | Personalized path: strong 1.1/1.2 are verified, then weak 1.4 comes before 1.3. |
| B | Adaptive difficulty: Easy → Medium → back to Easy with an explanation and an interactive demonstration. |
| C | Cross-module pointer remediation (`int old = update(score);` → 3.1). |
| D | Cross-module return-value remediation (`update(&score);` → 1.4). |
| E | Integration: everything demonstrated; a mixed problem fails on one tagged sub-skill, and only that sub-skill is revisited. |

## Progress

Phase-by-phase status: [`docs/PROGRESS.md`](docs/PROGRESS.md).
