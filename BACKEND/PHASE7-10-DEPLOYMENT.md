# CForge release plan: phases 7–10

## Phase 7: staging integrations
- Keep the existing Gemini tutor, rule fallback, hard-task rules, formal-session guard and versioned research records. Do not change the Gemini model during a study without approval.
- The capabilities endpoint reports configured features. Server visualization is opt-in (CFORGE_SERVER_VISUALIZATION_ENABLED=false by default). It uses the grading service's teaching interpreter, no shell or native C execution; it refuses locked, Hard, and independent verification/check activities. Browser visualization remains the existing fallback. Validate resource use, timeouts, snapshots, error parity and research assistance rules before enabling it publicly.
- Optional Gemini speech endpoint now returns WAV audio when enabled with a separate key. It is off by default; use synthetic narration for staging. The browser sends narration text, which may contain student-authored identifiers or values, so keep it disabled for research until the team has approved provider data handling and validated latency/audio, assistance restrictions and content fidelity. Browser narration remains the fallback.
- Rate limits for visualization and voice are in-process, per student and global; do not scale multiple instances until a shared quota mechanism is reviewed.

## Phase 8: validation gate
- On an isolated test database run Maven tests, grading Vitest, frontend typecheck, unit tests, answer-leak check and Playwright tests. Run these from the repository directories with npm ci first. Record exact commit, versions and actual results.
- Check /api/v1/health, registration, email links, password reset, verification on a phone while the desktop waits, protected routes, progress persistence, server-authoritative evaluation, Hard restrictions, formal guard, independent verification, provider failure fallback and load/resource behavior. The existing smoke script creates a synthetic account and resets its progress; do not run it on a participant account.
- No release until failures are fixed; do not treat a build or source review as passing live tests.

## Phase 9: research gate
- Read-only schema review against the existing SQL and authorized extraction plan; verify ai_interactions, laboratory engagement, formal assessment and version/provenance fields. Do not rerun migrations on the official database blindly.
- Confirm the formal pre/post assessment policy with researchers, instructor validation of criteria and published 207 activities, and data-use rules for Gemini. Freeze model, content, engine, software and thresholds for a study. Use the existing recomputation and controlled extraction tools on approved, deidentified records. Never use synthetic accounts as participant evidence.

## Phase 10: staging and deployment
1. Create a **private** grading service on Render (or equivalent private container host), repository branch ALVARADO_BRANCH, root directory BACKEND/grading-service, Docker runtime, Dockerfile ./Dockerfile. Set CFORGE_GRADING_SECRET to a strong random secret; set CFORGE_GRADING_HOST=0.0.0.0, CFORGE_GRADING_PORT=8081. Use the actual internal service address and port, not localhost. Private hosting may require a paid plan. Do not publish the grading service to the internet.
2. Create Spring Boot public web service on the same private network, root BACKEND/cforge-backend, Docker runtime, Dockerfile ./Dockerfile. Set health check /api/v1/health. Set the variables below in host settings, not GitHub or frontend. Use an isolated database until approved. Render free web services block outbound SMTP on ports 25/465/587; choose a paid web instance for the existing SMTP flow, or implement an HTTPS email API before using a free service.
3. Import CAPSTONE-CForge/CForge on Vercel using authorized organization access; root directory FRONTEND, Vite preset, Node 22+, branch ALVARADO_BRANCH for staging. FRONTEND/vercel.json runs the answer/key leak check and build. Set VITE_API_BASE_URL to the actual public HTTPS backend origin, WITHOUT /api/v1. Deploy and note the stable HTTPS frontend URL.
4. Set CFORGE_CORS_ORIGIN and CFORGE_FRONTEND_URL on Spring Boot to that exact stable HTTPS frontend origin. Redeploy backend. Do not set CFORGE_ALLOW_PRIVATE_HTTP_LINKS=true in production. Redeploy Vercel if its API URL changes. Verify from phone on mobile data and desktop on another network.
5. After approval, deploy the reviewed release to the team's production branch/domain with persistent JWT/grading secrets. Roll back to the previous verified release if any gate fails. Never copy participant data into public staging.

Backend environment names:
- SUPABASE_DB_URL=jdbc:postgresql://<session-pooler-host>:5432/postgres?sslmode=require
- SUPABASE_DB_USERNAME=postgres.<project-ref>; SUPABASE_DB_PASSWORD (secret)
- CFORGE_JWT_SECRET and CFORGE_GRADING_SECRET (distinct >=32 chars; grading secret must match private grading service)
- CFORGE_GRADING_URL=http://<private-service-address>:<port>
- CFORGE_CORS_ORIGIN and CFORGE_FRONTEND_URL=https://<actual-vercel-domain>
- SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD, SMTP_FROM, SMTP_AUTH, SMTP_STARTTLS, SMTP_SSL (provider settings)
- CFORGE_AI_ENABLED, GEMINI_API_KEY, GEMINI_MODEL (existing tutor)
- CFORGE_SERVER_VISUALIZATION_ENABLED=false until approved
- CFORGE_TTS_ENABLED=false, CFORGE_TTS_API_KEY, CFORGE_TTS_MODEL=gemini-3.8-flash-lite-tts (enable only in isolated staging with approved data handling)
- PORT provided by host; fallback 8080.

Only VITE_API_BASE_URL belongs on Vercel. Set passwords and keys in backend host secrets, not in the frontend. The Docker files exclude .env files from build context. No production deployment or database change is implied by adding these files.
