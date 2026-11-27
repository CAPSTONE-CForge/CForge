# What is simulated in CForge

Kept in sync with the in-app disclosure (Profile and Settings → *What is simulated*, `src/pages/Simulated.tsx`). Rule: a feature is never reported complete because its screen exists.

| Part | Status | Details |
|---|---|---|
| C execution | **Real, teaching subset** | CForge's own interpreter (`src/engine/c`) parses and executes the code and records step snapshots. Memory addresses are simulated. Undefined behaviour (uninitialized, NULL or dangling pointers, out-of-bounds access, use-after-free, double free) is reported as an error instead of running. **Input:** `scanf` and `getchar` read from the test’s prepared standard input (there is no interactive keyboard). **Not supported:** `enum`, `union`, `goto`, function-like macros, variable-length arrays, files, multiple translation units. **Limitation:** type errors such as an int passed to an `int *` parameter are found *while running*, so only executed paths are checked, and output printed before such an error is discarded. |
| Grading | **Real, in the browser in mock mode** | Deterministic tests compare outputs with the reference solution run by the same interpreter, plus concept checks (regular expressions on the code, and a leak check). A program that only compiles is never counted as correct. |
| Sub-skill diagnosis | **Rule-based** | Signals in order: diagnostics, test tags, check tags, trace divergence, signature mismatch. If none applies, the result says so. Sub-skill tags still need instructor review. |
| AI tutor | **Simulated, rule-based (mock mode)** | Hints and answers are built by rules from the activity, the last evaluation and the visualizer step. No generative model is connected. It never shows corrected code or expected output. |
| Voiceover | **Browser text-to-speech** | Web Speech API reads the step narration. Off for Hard activities. Voices depend on the browser. |
| Backend and database | **Mock until the team's API is connected** | In mock mode, accounts, progress, grading and the tutor run in this browser (`localStorage`). The mock login is not secure: passwords are salted SHA-256 hashes stored locally. |
| Reference solutions in mock mode | **Exposed to a determined student** | With no server, the bank and its reference solutions are part of the downloaded app, in a separate lazily loaded file. They stay on a server only if the backend team grades server-side (options b or c in `API_CONTRACT.md` §0). |
| Adaptive thresholds | **Provisional** | Demonstration values, editable in Settings, subject to research and instructor validation. |
| Content | **Needs instructor review** | 345 activities, 48 sub-skills, 41 error patterns, 34 diagnostic and 39 quick-check items written for this prototype. **Sub-skill tags are inferred by transparent rules** (`src/content/tagging.ts`) from the reference solution and test code, with explicit overrides; **per-activity hints are generated** from the activity’s primary sub-skill. Both need instructor review. |
| Demo scenarios A–E | **Not available in Phases 1–6** | They are being rebuilt to replay real code submissions through the grader and the engine (Phase 7). |
