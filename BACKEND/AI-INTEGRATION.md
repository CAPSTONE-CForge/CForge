# Gemini AI tutor

Spring Boot optionally calls the Gemini REST API over HTTPS. Existing T1/T2 APIs retain their response structure, with optional source labels. Default model: gemini-3.1-flash-lite; choose an available model in your AI Studio project. No database migration, new SDK or frontend source change required.

## Run
1. Create an API key at https://aistudio.google.com/apikey. Check quotas, billing and terms before use with students.
2. Pull ALVARADO_BRANCH. Stop both backend processes and the frontend. Run Start-CForge.ps1, supply the usual DB/SMTP values, answer y at the AI prompt, paste the key locally and select the model (Enter for default). Answer N for rules only. The key stays in the Spring Boot process environment. Never paste it into chat, frontend .env or Git.
3. Start-Frontend.ps1 launches the latest reviewed research-aligned frontend 72ade573bd2b11e07ff47d4ab86f582c761eed2f in a new detached worktree, checks the API-mode bundle and serves the production build on localhost. The legacy -TutorPreview switch selects the same revision.
4. Sign in with a verified account, open an unlocked Easy or Medium activity, request a hint and a quick question. Inspect DevTools Network -> /api/v1/tutor/ask and /tutor/hints. A real accepted model response has source "ai" (on the hint object for T1) and simulated false for T2. Rules fallback has source "rules" and simulated true for T2. Health does not test Gemini.
5. For manual launch using .env, set CFORGE_AI_ENABLED=true, GEMINI_API_KEY and GEMINI_MODEL. Test-FrontendApi.ps1 accepts either tutor source and prints it; an AI response must be observed to prove actual provider success.

## Controls
- The grading engine validates dynamic hint caps (Hard practice allows Level 1) and rejects Hard tutor questions and all verification/check tutor assistance before AI. Hint assistance is recorded in a DB transaction before external I/O. AI never decides correctness, mastery, progression or grading.
- Only curated curriculum guidance and bounded line metadata/categories generated inside the grading service are sent to Gemini; no raw student code, names, emails, identifiers, evaluations, hidden tests, reference answers or raw narration. Context can still reflect a learner's activity; review provider terms and institutional privacy rules.
- Strict prose checks reject common code/output/answer forms and require a level-three guiding question. These are heuristic guardrails, not a guarantee that generative text cannot reveal an answer or make mistakes. Review outputs on representative activities before student use.
- Fallback on disabled AI, rejected text, busy concurrent slots, provider failure, timeout or daily cap. Provider call timeout 12 seconds; no retries. Local limits: 6 requests per student/minute, 24 total/minute, 2 simultaneous provider calls, up to 200 provider calls per UTC day per process. Minute limit sends 429 with Retry-After. Counts reset on restart and are not a shared billing cap; configure provider-side budgets and distributed controls before deployment.
- No keys, prompts, response content or provider error body logged by the AI client. No full runtime or live Gemini test performed remotely.
