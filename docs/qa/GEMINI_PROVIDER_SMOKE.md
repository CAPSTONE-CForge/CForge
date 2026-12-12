# Gemini provider smoke checks

Normal frontend tests and Maven tests are mocked or local and make no Gemini requests. The opt-in smoke class is skipped by default. It checks the configured Tutor model and TTS model directly through CForge's production provider clients, not through a signed-in end-to-end session.

## Configuration

Use the backend's existing environment or local ignored `.env`. The two providers use separate configuration entries:
- Tutor: `CFORGE_AI_ENABLED`, `GEMINI_API_KEY`, `GEMINI_MODEL`.
- Speech: `CFORGE_TTS_ENABLED`, `CFORGE_TTS_API_KEY`, `CFORGE_TTS_MODEL`.

The smoke class explicitly enables the selected provider for the test. It does not alter the running application's configuration. Never print, commit or share API keys. The capability flags report enabled configuration, not a successful provider call.

## Windows PowerShell

From BACKEND/cforge-backend, use only when you intend to consume quota:

```powershell
$env:CFORGE_LIVE_SMOKE = "true"
try {
  mvn.cmd "-Dtest=GeminiProviderSmokeTest" test
} finally {
  Remove-Item Env:CFORGE_LIVE_SMOKE -ErrorAction SilentlyContinue
}
```

At most two generation requests (one Tutor, one speech) are made per run, with no automatic retry in these tests. To test just one, use `"-Dtest=GeminiProviderSmokeTest#speechProviderReturnsWav"` or `"-Dtest=GeminiProviderSmokeTest#tutorProviderResponds"`. If your keys exist only in a launcher's protected environment, run the test in a shell that already has the configuration; do not copy secrets into tracked files.

A passing smoke test verifies a usable provider response and WAV header or tutor filter acceptance. It does not establish audio quality, delivery through the authenticated API, assessment enforcement or research validation. For the latter, use a synthetic account on an isolated environment and test the actual UI. If the provider fails, check the sanitized backend status and confirm model availability in your Google project before retrying.

## Manual UI checks

1. Sign in with a verified synthetic student. Inspect the response from GET /api/v1/capabilities (do not share authorization headers).
2. Open a permitted lab and run its prepared code. Enable voice and press Play, then Pause before a response finishes. The voice and visualizer should remain paused until Play.
3. In an eligible Easy or Medium activity, ask one conceptual Tutor question. Check whether the UI labels the result AI-generated or rule-based. A rule-based result may mean disabled configuration, quota, provider failure or filtering; never assume the provider worked.
4. Confirm the silent module overviews make no speech calls. Confirm restricted assessment modes do not offer AI guidance or narration. Do not intentionally exhaust quota or alter live student records.
