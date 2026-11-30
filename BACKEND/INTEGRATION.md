# Frontend integration

Backend branch: ALVARADO_BRANCH. The pinned frontend revision is 72ade573bd2b11e07ff47d4ab86f582c761eed2f on CARCUEVA_BRANCH. No tracked frontend files need changes. The existing client appends /api/v1 to the configured backend origin.

From the repository root, after pulling ALVARADO_BRANCH:

1. Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\BACKEND\Start-CForge.ps1` and enter the Session pooler and SMTP credentials locally.
2. Open http://localhost:8080/api/v1/health. Both database and grading should say UP.
3. In another terminal run `powershell -NoProfile -ExecutionPolicy Bypass -File .\BACKEND\Start-Frontend.ps1`. The script checks backend readiness, creates a detached frontend worktree outside the repository, installs dependencies, runs the API answer-leak bundle check, builds and serves the API-mode production bundle on a fixed port.
4. Open http://localhost:5173 and create a test account and verify its email. In DevTools > Network, requests should target localhost:8080/api/v1.
5. In another terminal run `powershell -NoProfile -ExecutionPolicy Bypass -File .\BACKEND\Test-FrontendApi.ps1`. This imports the actual frontend API client from the untouched worktree. It checks CORS, authentication, profile, password change, startup data, challenge locks, activity privacy, newest-wins drafts, fixed settings, grading idempotency, tutor, events and reset. Live reset-link email delivery needs a separate manual test. It creates a separate account using a new email address you control that remains in Supabase. It does not execute the React UI itself.

Keep all shared secrets server-side. Gemini is optional; the rule-based tutor remains the fallback. See AI-INTEGRATION.md for setup, limits and validation.

The scripts and readiness endpoint are provided for local verification. Runtime execution has not been verified in the development environment (network access and Maven unavailable). Do not treat a pushed commit as a passing test.
