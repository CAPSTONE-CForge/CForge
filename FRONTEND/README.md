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
| `npm run check` | type-check, lint, unit tests, content validator (run before every commit) |
| `npm test` | Vitest unit tests (engine, grading, adaptive rules, services) |
| `npm run test:e2e` | Playwright end-to-end tests (first run: `npx playwright install chromium`) |
| `npm run validate:content` | runs every reference solution through the interpreter and checks the bank |
| `npm run export:content` | writes `export/` JSON for the backend (public catalogue + server-only content) |
| `npm run build:single` | one self-contained `dist/index.html` |

## Mock mode vs API mode

Copy `.env.example` to `.env` (never commit `.env`):

```
VITE_API_MODE=mock          # default: everything runs in this browser (localStorage)
VITE_API_MODE=api           # use the team's backend
VITE_API_BASE_URL=http://localhost:8080
```

Components never call `localStorage` or `fetch`. Everything goes through `src/services` (Auth, Content, Progress, Evaluation and Tutor, each with a Mock and an Api implementation).

## Structure

See [`docs/FRONTEND_ARCHITECTURE.md`](docs/FRONTEND_ARCHITECTURE.md). In short:

| Folder | Contents |
|---|---|
| `src/engine/c` | the C interpreter |
| `src/engine/grading` | grading and sub-skill diagnosis |
| `src/adaptive` | the pure adaptive engine |
| `src/content` | objectives, sub-skills, the 345 activities, items, labs |
| `src/services` | mock and API services |
| `src/pages`, `src/components` | the UI |

## What is simulated

See [`docs/SIMULATED_FEATURES.md`](docs/SIMULATED_FEATURES.md), which is also in the app under Profile and Settings. In brief:
- **C execution** is real, but a teaching subset with simulated addresses.
- **The AI tutor** is rule-based in mock mode.
- **The backend** is mocked until the team's API is connected.
- **The thresholds** are provisional.
- **The content** needs instructor review.

## Demo scenarios

Go to Profile and Settings → Demonstration scenarios. Each scenario creates a separate account labelled "Demo data — simulated student" and builds its history by replaying real submissions through the grader and the adaptive engine. Mock mode only.

| Scenario | What it shows |
|---|---|
| A | Personalized path: strong 1.1/1.2 are verified, then weak 1.4 comes before 1.3. |
| B | Adaptive difficulty: Easy → Medium → back to Easy with an explanation and an interactive demo. |
| C | Cross-module pointer remediation (`int old = update(score);` → 3.1). |
| D | Cross-module return-value remediation (`update(&score);` → 1.4). |
| E | Integration: everything demonstrated; a mixed problem fails on one tagged sub-skill, and only that sub-skill is revisited. |

For C, D and E, press **Check My Skill** once more. Because the prerequisite is already applied, it is the repeated mistake that opens the quick check.

## Tests

| Suite | What it checks |
|---|---|
| `npm test` (Vitest) | Interpreter; grading and the five diagnosis signals; no-reveal rules; status, difficulty, unlocking, escalation and remediation rules; demos; the content validator (all 345 reference solutions) |
| `npm run test:e2e` (Playwright, Chromium) | New-student state; Workspace; predict-first; trace and memory visualizer locks; diagnostic → personalized path; Scenario C full loop and its slip branch; Scenarios D and E; reset progress |

## Progress

Phase-by-phase status: [`docs/PROGRESS.md`](docs/PROGRESS.md).
