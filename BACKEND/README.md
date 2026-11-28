# Local development quick start

Use Windows PowerShell from the repository root.

```powershell
git switch ALVARADO_BRANCH
git pull --ff-only origin ALVARADO_BRANCH
powershell -NoProfile -ExecutionPolicy Bypass -File .\BACKEND\Start-CForge.ps1
```

The launcher installs grading dependencies, runs Maven tests, prompts for the CForge Session pooler hostname, username and database password, and starts both backend processes. It generates fresh secrets for each run. It does not save the password or secrets to disk. Alternatively use the persistent local .env instructions in cforge-backend/README.md. Ensure both processes have finished starting.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\BACKEND\Test-CForge.ps1
```

The smoke test registers a new synthetic account in Supabase, exercises authentication, content, drafts, settings, progress and diagnostic grading, then resets its own progress and logs out. The synthetic account remains; no real accounts are changed. This is not a full end-to-end or production security test.

For frontend testing, create a separate detached worktree (use an unused destination):

```powershell
git fetch origin CARCUEVA_BRANCH
git worktree add --detach ..\CForge-frontend origin/CARCUEVA_BRANCH
Set-Location ..\CForge-frontend\FRONTEND
npm ci
$env:VITE_API_MODE = 'api'
$env:VITE_API_BASE_URL = 'http://localhost:8080'
npm run dev
```

Open http://localhost:5173. Vite receives its API configuration through the local terminal environment; no frontend source or branch is changed. Register a test student, open a learning activity, and check the Network tab for /api/v1 calls. Run the launcher again after closing both backend service windows. If you have a different Vite port or origin, configure CFORGE_CORS_ORIGIN in a manual backend launch.

The scripts were committed for local execution; they have not been executed in the remote development environment.
