# Frontend integration

Backend branch: ALVARADO_BRANCH. The pinned frontend revision is da19d29784ad0bf450232f82aae469aefb113c74 on CARCUEVA_BRANCH. No tracked frontend files need changes. The existing client appends /api/v1 to the configured backend origin.

From the repository root, after pulling ALVARADO_BRANCH:

1. Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\BACKEND\Start-CForge.ps1` and enter the Session pooler and SMTP credentials locally.
2. Open http://localhost:8080/api/v1/health. Both database and grading should say UP.
3. In another terminal run `powershell -NoProfile -ExecutionPolicy Bypass -File .\BACKEND\Start-Frontend.ps1`. The script checks backend readiness, creates a detached frontend worktree outside the repository, installs dependencies and starts Vite with API mode and a fixed port.
4. Open http://localhost:5173 and create a test account and verify its email. In DevTools > Network, requests should target localhost:8080/api/v1.
5. In another terminal run `powershell -NoProfile -ExecutionPolicy Bypass -File .\BACKEND\Test-FrontendApi.ps1`. This imports the actual frontend API client from the untouched worktree. It checks CORS, authentication, startup data, activity privacy, drafts, settings, grading, tutor, events and reset. It creates a separate account using a new email address you control that remains in Supabase. It does not execute the React UI itself.

Keep all shared secrets server-side. No external AI service is required for the rule-based tutor; keep that tutor for the initial integration. Add an external AI provider only after the core contract works and agree on answer-visibility rules and a budget.

The scripts and readiness endpoint are provided for local verification. Runtime execution has not been verified in the development environment (network access and Maven unavailable). Do not treat a pushed commit as a passing test.
