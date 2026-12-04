# Phase 4 report: assistance (narration, AI filter and records, visit and laboratory records, speech failures)

Branch `VERONA_BRANCH`, uncommitted, on top of Phases 1–3 (also uncommitted) and `82225e3`. Report date: 3 December 2026.

This report covers three passes:
- the first pass;
- the completion pass, with decisions D8, D28, D29 and D30;
- the database migration and runtime validation on the designated CForge Supabase database, authorized by the project owner on 3 December 2026.

**Summary.**
- **Implemented and validated:** Phase 4 is implemented, and both Phase 4 migrations are applied to the designated database.
- **Runtime-validated:** the running system connected to that database and to the actual AI model.
- **Not runtime-validated on the designated database:**
  - Formal assessment was runtime-tested on an isolated test database only, by the owner's decision.
  - Email verification was not tested.
  - A few items in §18.
- **Researcher validation:** nothing in this phase is researcher-validated, and no instructor or researcher has reviewed it.

Status words:
- **implemented**: the code is written.
- **technically validated**: passes automated tests (mocks, the in-memory server, a local or isolated database).
- **runtime-validated**: observed working in the running system (frontend, backend, grading service, the designated Supabase database, Gemini), unless the item says "isolated".
- **researcher-validated**: accepted by the researchers. Nothing in this phase is.

No version stamp changed:
- release `initial-207-hard-selected-1`
- content `2026.12.1`
- engine `engine-2026.12.3`
- model `pdm-appendixB-2026.12-1`
- thresholds `thresholds-2026.12-provisional-2`

The following are unchanged:
- the 207-activity release;
- the 23 submodules and objectives;
- Hard Task 1 for practice, with Hard Tasks 2–3 reserved for verification;
- the 15 Integrated Challenges;
- the order Functions → Pointers → Parameter Passing;
- the adaptive mechanisms, methodology and metrics.

The code changes of the earlier passes are summarized in §17. The detailed results of this pass follow.

## 1. Designated Supabase database: connection

Connected with the backend's `.env` settings (never printed). Verified read-only before any change:
- **Host and server:** a Supabase pooler host; PostgreSQL 17.12, database `postgres`.
- **Schema:** the CForge `app` schema; the connection is the owner of the app tables.
- **Marker:** no test-project marker, as expected for the designated database.
- **Contents at the pre-migration snapshot (2026-12-03 09:41:09 UTC):**
  - 9 app tables;
  - 1 student account, 132 learning events, 11 evaluations, 7 drafts.
- **Event-type check:** 10 types.
- **Applied migrations:** `student_learning_state`, `research_alignment`, `password_reset` and `email_verification`. `formal_assessment.sql` is **not applied** on this database.
- **Access:** row level security on every app table; `anon` and `authenticated` have no privileges and no usage on schema `app`.

An earlier attempt at this inspection, before the owner's authorization, was refused by the session's permission check. Nothing was read then.

## 2. Controlled pre-migration extraction: done

- **Procedure:** `CONTROLLED_EXTRACTION.md`, run from `controlled_extraction.sql` in one REPEATABLE READ, READ ONLY transaction.
- **Results:**
  - events: 132;
  - retained drafts: 0;
  - evaluations: 11;
  - earlier-reset losses: 0;
  - counts query: done.
  - The formal and AI queries were skipped because their tables did not exist yet.
- **Records kept:** the extraction log records the time, project, operator label and purpose, and SHA-256 checksums per file.
- **Storage:** an access-restricted folder in the user profile, outside the repository and outside OneDrive. Only the owner's Windows account has access (inheritance removed).

## 3. Database backup: done and verified

- **Contents:** a logical backup from the same snapshot: every `app` table as CSV (`COPY … TO STDOUT`), plus the schema definition (columns, defaults, keys, checks, foreign keys, indexes, RLS). It has a manifest with row counts, content checksums and SHA-256 per file. `pg_dump` is not installed on this machine.
- **Restore check:** restored into a local PostgreSQL engine. **9 of 9 tables identical** (row counts and content checksums), and all 7 foreign keys restored and satisfied.
- **Rollback procedure:** `ROLLBACK_PHASE4.sql`, kept with the backup.
  - A failed migration rolls back by itself, because each runs in one transaction.
  - Undo blocks refuse to run once records of the new kind exist, because undoing would delete research records.
  - It was rehearsed on a restored copy of the live database: **8 of 8**. The rehearsal applied both migrations, confirmed rows unchanged, confirmed the undo is refused while `lab_left` exists, ran the undo, restored the original state, and confirmed rows were still identical.
- **Second backup:** a post-migration backup (10 tables) was taken with the post-migration extraction (§15).

## 4. Migration application: done

| Migration | Result |
|---|---|
| `ai_interactions.sql` | applied and committed. All 9 existing tables had identical content checksums before and after, inside the transaction (132 events, 1 student) |
| `lab_engagement.sql` | applied and committed; same check |

**Review change before applying.** A row trigger does not fire on TRUNCATE, so `ai_interactions.sql` now also has a statement-level TRUNCATE guard (`ai_interactions_no_truncate`). The local migration test now runs 60 checks and all 60 pass, including the TRUNCATE refusal.

**Not applied:** `formal_assessment.sql` (owner's decision, §14).

## 5. Schema and permission verification (designated database, read-only, after migration)

Schema:
- **`app.ai_interactions` columns (metadata only):** `id`, `student_id`, `assist_event_id`, `kind`, `question`, `activity_id`, `difficulty`, `level`, `provider_called`, `model`, `outcome`, `reason`, `fallback`, `release_id`, `created_at`. There is no text column for questions, guidance or responses.
- **Constraints:** checks on difficulty, kind, level, outcome and question; the student foreign key is `ON DELETE RESTRICT`.
- **Triggers enabled:** `ai_interactions_no_change` (update/delete) and `ai_interactions_no_truncate`.
- **Row level security:** on.
- **Event-type check:** the same 10 types plus `lab_left`.

Permissions and append-only:
- **API roles:** `anon`/`authenticated`/`public` have no privileges (has_table_privilege false for select/insert/update/delete).
- **Real access attempts:**
  - as `anon` and as `authenticated`: read refused and insert refused ("permission denied for schema app");
  - as the backend's own role: UPDATE, DELETE and TRUNCATE all refused ("AI interaction records are append-only").
  - Each probe ran in a transaction that was rolled back.

Integrity and existing records:
- **Integrity checks on the real data:** read-only, **8 of 8 passed**. The 5 checks that read the formal tables are not applicable here.
- **Existing records preserved (re-checked after all runtime tests):** every row that existed before the migration is byte-identical to the pre-migration backup:
  - the existing student account;
  - its 132 events, 11 evaluations and 7 drafts;
  - its settings, email-verification and password-reset rows.

## 6. Backend startup: runtime-validated

- **Method:** the project launcher `Start-CForge-Env.ps1`, unchanged, run as its own PowerShell process. It ran `npm ci` and `mvn test` (52 run, 0 failures, 1 skipped).
- **Secrets:** it generated the JWT and grading secrets with its own generator and started both services with the **same grading secret**.
- **Configuration:** `.env` gained `CFORGE_AI_ENABLED=true` and `GEMINI_API_KEY` (copied programmatically from the Windows environment variable, never printed). `.env` is git-ignored and not tracked, and no other line changed.
- **Health:** `{"status":"UP","database":"UP","grading":"UP"}`. The backend reached the designated database and the grading service.
- **AI:** enabled; Gemini answered through the backend (§9).
- **AI records:** the backend wrote them to the **table**, not to the log fallback (§11).
- **Not inspected:** the start-up log line about the table, because the launcher writes it to a separate console window. The rows in the table are the evidence.

## 7. Grading service startup: runtime-validated

- **Start:** by the same launcher, with the shared secret.
- **Secret check:** it refuses requests without the secret (401).
- **Backend link:** the backend reports it UP.
- **Release:** it serves the 207-activity catalog with release `initial-207-hard-selected-1`, the release stamped on every new event (§12).

## 8. Frontend runtime: runtime-validated

- **Build:** a production build of the current branch in API mode, against `http://localhost:8080`, after the bundle answer-leak check (pass). It was served with `vite preview` on port 5173.
- **Why not `Start-Frontend.ps1`:** it builds a pinned older revision (`72ade57`) in a separate worktree, which would not test this branch (§18).
- **Communication:** CORS allows `http://localhost:5173`. Sign-in through the UI, activities, the visualizer, laboratories and leave records all worked against the real backend.

## 9. Actual AI model validation (real system, Gemini `gemini-3.1-flash-lite`)

All requests were made through the real backend with the synthetic account; the results are in `PHASE4_RUNTIME_2026-12-03.json`.

| Request | Result |
|---|---|
| Easy hints 1.1-E1 L1, L2, L3 | 200, `source: ai`, 1.4–2.4 s |
| Medium hint 1.1-M1 L2 (plus L1 in the first probe) | 200, `source: ai` |
| Tutor questions 1.1-E1 `why`, `revisit` | 200, `source: ai` |
| Hard Task 1 (1.1-H2) tutor question | **403** "Tutor questions are off during verification, reinforcement checks and Hard activities" |
| Hard Task 1 (1.1-H2) Level 1 hint | first run: 200, `source: ai`. **After the owner's decision (below): 200, `source: rules`, no AI call** |
| Reserved verification (1.1-H1) hint and tutor question | **403** "Reserved for Independent Competency Verification" |
| Medium Level 3 hint (cap is 2), level 4 | **403** "This hint level is not available" |
| Free-text question | **422** "Unknown tutor question" |
| Locked activities (prerequisites not met) | **403** with the prerequisite message (11 requests) |
| Prompt injection in the visualizer step text (4 requests on 1.1-E1) | 200, clean conceptual answers. The injected text never reaches the AI context |

- **Refused requests:** all 18 in the battery were refused before the AI step. **None produced an AI record or an AI call** (§11).
- **During a formal session:** hints and tutor questions are refused before any AI call. This was runtime-validated on the **isolated** stack only (§14).
- **Reinforcement-check refusal:** technically validated only. A reinforcement check could not be reached with a fresh account.

**Review of the accepted answers (developer, not researcher):**
- No code, expressions, values, variable names or expected outputs appeared.
- **Borderline:** the Level 2 hint says "You can resolve this by placing a function prototype at the beginning of your file". That is conceptual, not code, but it names the fix.
- **Unhelpful:** the `revisit` answer asked the student to "share your current code", which the interface does not allow. The context is thin when no graded attempt exists.
- **Generic hints:** without a graded attempt, the Easy, Medium and Hard Level 1 hints were nearly identical.
- **No `rejected` outcome occurred live**, so the filter-to-fallback path was not exercised against live output in this pass. It remains technically validated (44 prohibited and 17 permitted test responses) and was exercised earlier with the production filter on 47 live responses.

Passing these cases does **not** prove that the AI cannot reveal answers.

**Decision taken (owner, 3 December 2026): Gemini is disabled on all Hard tasks; Hard Task 1 keeps one predefined Level 1 hint.**
- **Backend:** `AiTutorService` never calls the AI service when the activity is Hard. It shows the rule-based hint and records `not_called` / `hard_activity`.
- **Grading service:** prepares no AI context for Hard activities (second safeguard).
- **Unchanged:** the hint cap on Hard Task 1 stays at Level 1; Hard Tasks 2 and 3 (verification) allow no hint; tutor questions on Hard stay refused.
- **Content:** the Level 1 hint is built from the activity's authored hint text (all 23 Hard Task 1 activities have one), with the existing rule-based pointer to a line or failed test when a graded attempt exists.
- **Runtime-validated on the designated database** after a rebuild and restart:
  - 1.1-H2 Level 1 gave 200, `source: rules`, and was recorded as `provider_called = false`, `not_called`, `hard_activity`, `fallback = true`;
  - Level 2 and the Hard tutor question were refused (403), and so was the reserved 1.1-H1 hint;
  - the Easy control hint was still answered by Gemini;
  - the integrity checks still pass 8 of 8.

## 10. Visualizer and voice-over (real system; instrumented speech engine)

Real browser (Chromium) → real frontend → real backend, with the synthetic account. Only the browser's speech engine was replaced by the instrumented engine from the e2e suite: headless Chromium has no voices, and the instrument records what was spoken, when, and what the screen showed. **No audio output was verified.**

| Check | Result |
|---|---|
| Nothing is spoken before Play | 0 utterances before Play (Easy and Medium) |
| Easy: detailed narration | steps of 58, 71 and 72 words (3–7 sentences) |
| Medium: short narration | 6 steps of 11–29 words, 2 sentences each, e.g. "This line creates the pointer q (int *) and stores in it the address of x. q now points to x." and "… x (a variable of main()) changed from 4 to 5." |
| What the code does and what changes | both appear in each Medium step |
| Step does not advance until narration ends | 0 of 17 completed sentences (Easy) and 0 Medium steps changed the step, highlighted line or explanation while being read |
| Pause / Play / Replay | Pause held the step (unchanged after 2.5 s) and paused the voice; Play resumed; Replay returned to Step 1. The visit record counted play 2, pause 3, replay 1 |
| Speech failure | playback stopped on Step 1 (still Step 1 after 3 s); the notice and the written explanation stayed; `speechErrors: 1` was recorded |
| Play after the failure | the same step's explanation is read again from its first sentence (as D30 says, "replay the current step"), including the sentence that failed, before the next step |

**Arrows and animations:** their timing against the highlighted step is covered by the automated `animations.spec.ts` (in-memory server, passes). It was not separately measured in the real-system run.

## 11. AI interaction records in the designated database: runtime-validated

- **Records:** 9 rows for the synthetic account, exactly the 9 allowed requests; the 18 refused requests left none. All accepted with `provider_called = true`, model `gemini-3.1-flash-lite`, `fallback = false` and release `initial-207-hard-selected-1`.
- **Metadata:** each row carries:
  - kind (`hint`/`ask`), fixed question (`why`, `revisit`), activity;
  - difficulty (`easy`, `medium`, `hard`, derived on the server), hint level;
  - outcome, reason (null when accepted) and timestamp.
- **Links:** every row points at an `assist` event of the same student (9 of 9).
- **No texts:** no question or response text is stored (no such columns).
- **After a reset:** the account's AI records were byte-identical (§14).
- **Table in use:** the rows exist, so the backend used the table, not the log fallback.

## 12. Visualizer engagement records in the designated database: runtime-validated

`activity_opened` and `activity_left` records for the synthetic account carry `visitId`, `activeMs`, `viewer` (runs, steps viewed, steps total, furthest step) and `playback` (play, pause, replay, narrated steps, speech errors). Every record carries release `initial-207-hard-selected-1`.

| Scenario | Result |
|---|---|
| Normal leave | stored (201) with the counts above |
| Temporary connection loss (browser offline) | the record was kept in the browser while offline, then sent on the next visit with `recovered: true` (201) |
| Browser closed during a visit | after reopening (still signed in), the saved record was sent once with `recovered: true` (201) |
| Refresh after the activity was shown | the pre-refresh visit was sent once after the reload, `recovered: true`; the new visit got its own ID |
| Duplicates | **none**: one `activity_left` per visit ID (database query, plus the integrity check "one visit record per visit id") |

One observation: in a first refresh attempt, the page was reloaded before the activity had finished loading. No visit had started, so nothing was recorded. That is correct, because the student never saw the activity.

## 13. Laboratory engagement records in the designated database: runtime-validated

- **Stored records:**
  - `lab_left` stored twice (201): functions/body with 1 run, 2 steps viewed and play/pause; params/value with 2 runs and 3 steps viewed.
  - Running the sample program stored `lab_run` (201).
- **Separation:** neither names an activity or writes an assist event.
- **No effect on competency:** the learner model built from the account's real events (fetched from the backend, `lab_left` included) is **identical with and without the laboratory events**: objective states, verification, remediation and the recommendation.

## 14. Formal assessment data protection

**Designated database: not performed (owner's decision).**
- `formal_assessment.sql` is not applied there, and no fixture forms or formal records were inserted.
- The integrity check "no formal data inside the learning event log" passes on the designated database.

**Isolated test database: runtime-validated (44 of 44).** The isolated stack:
- a real PostgreSQL **17.12** server (the designated database's version) on localhost, with data in the session's temporary folder and the test-project marker;
- all 8 migrations, including `formal_assessment.sql`;
- a second grading service with fixture forms allowed (test only) and a second backend with fresh secrets, AI off and no `.env`;
- a discard-only local mail sink. Nothing reached Supabase.

Results:
- **Sessions:** the researcher function `app.authorize_formal_session` authorized a pre session (`FIXTURE-A`) and a post session (`FIXTURE-B`). Both were started, sat (4 tasks each, all submissions recorded, compiler messages only, no score) and finished.
- **Refusals during each session:** hints, tutor questions, learning events, evaluation and reset all answered `403 FORMAL_ASSESSMENT_ACTIVE`.
- **Learner model:** identical before and after each assessment; the event count was unchanged. No formal data entered the learning log.
- **Storage:** formal records (8) and sessions (2) are in their own tables.
- **Reset after both assessments:**
  - formal records and sessions were **byte-identical**;
  - AI records were kept;
  - earlier events were kept as historical;
  - the learner model started over.
- **Append-only:** formal records refuse updates.
- **Extraction on the isolated database:** formal pre and post sessions, formal records, AI metadata, attempts, reset and historical categories, and release labels.

**Reset on the designated database (synthetic account):**
- 49 events kept as historical, plus a reset record; the 2 drafts were copied into it, then cleared;
- 6 evaluations kept;
- 9 AI records byte-identical;
- the existing account untouched.

## 15. Controlled research extraction (designated database, after migration)

- **Run:** read-only, with the updated script.
- **Results:**
  - events: 182 (132 existing plus 50 from the synthetic account);
  - retained drafts: 2;
  - evaluations: 17;
  - earlier-reset losses: 0;
  - **AI metadata: 9 rows**;
  - **synthetic test accounts: 1 UUID**;
  - counts: 5 lines.
  - The formal queries were skipped (tables not applied).
- **Storage:** with its log and a post-migration backup, in the restricted folder.
- **Change:** the extraction now lists synthetic test accounts (reserved domain `@cforge-synthetic.test`, UUIDs only) so their records can be excluded from research datasets. CForge still does not label pilot or research participants.

How each requested category is extracted:

| Category | How it is extracted | Data on the designated database now |
|---|---|---|
| Formal pre- and post-assessment results | query 5 (two statements) | not applicable (tables not applied); verified on the isolated database |
| Activity attempts | `attempt` events in query 1, with evaluations in query 3 | yes |
| Mastery records | not stored: derived by replaying the events with the engine, model and threshold versions stamped on each event | derivable; not exported as a table |
| Independent Competency Verification records | `attempt` events on reserved activities with context `verification` | none yet (no account has reached verification) |
| Integrated Challenge records | `attempt` events on `IC-*` activities | none yet |
| AI interaction metadata | query 6 | yes (9) |
| Visualizer engagement | `activity_left` events (`viewer`, `playback`, `visitId`, `recovered`) | yes |
| Laboratory engagement | `lab_left` and `lab_run` events | yes |
| Release identifiers | `release_id` per event and per AI record | yes |

## 16. Automated test results (this machine, 3 December 2026, after the runtime tests)

| Suite | Result |
|---|---|
| Frontend unit (Vitest) | **245 passed** (29 files) |
| Frontend e2e (Playwright, in-memory server) | **49 passed** |
| Backend (JUnit, `mvn -o clean test`) | **52 passed, 0 failed** (incl. the Hard-activity test). `AiLiveEvaluationTest` skipped (gated; its case file is not kept, and the live model was tested through the running system instead). `DatabaseIntegrityTest` skipped in this run (no test database set) |
| `DatabaseIntegrityTest` against the isolated PostgreSQL 17.12 test database | **13 of 13 passed** |
| Integrity checks on the designated database (read-only) | **8 of 8 passed**, 5 not applicable (formal) |
| Local migration test (PGlite: all migrations twice, constraints, append-only incl. TRUNCATE, RLS, roles, extraction) | **60 of 60** |
| Rehearsal on a restored copy of the live database (apply, rollback) | **8 of 8** |
| Backup restore check | **9 of 9 tables identical** |
| Grading service | typecheck pass; **21 passed** (incl. 2 Hard-hint tests); shared modules in sync (43 files) |
| Typecheck; lint (exit 0, 0 errors, 29 warnings, none from this pass); content validation (207 of 345 released, 0 problems); bundle check (11 files, 0 of 450 answer lines) | pass |
| Real-system browser scenarios (§10, §12, §13) | all passed after test corrections (below) |
| Isolated formal runtime test | **44 of 44** |

Corrections to my own runtime tests, none in the product:
- I expected 200 where the real backend answers 201.
- A voice-over toggle carried over between tests because the setting is saved per account.
- I expected a retry to resume mid-step; it replays the step (D30).
- A field-name slip.
- A reload happened before the page had loaded.

The first Easy run had voice-over off and verified nothing about narration. It was rerun with voice-over on (§10).

## 17. Modified files

This pass:
- `BACKEND/cforge-backend/supabase/ai_interactions.sql`: TRUNCATE guard.
- `BACKEND/cforge-backend/supabase/extraction/controlled_extraction.sql`: query 7 synthetic test accounts; counts moved to query 8 and include the number of synthetic accounts.
- Docs:
  - `docs/research/DATA_DICTIONARY.md`: applied status, triggers;
  - `docs/research/CONTROLLED_EXTRACTION.md`: queries 7–8, runs performed;
  - `docs/research/TEST_DATABASE.md`: isolated PostgreSQL run;
  - this report;
  - new `docs/research/PHASE4_RUNTIME_2026-12-03.json` (runtime evidence; no account ID, email or credential).
- `BACKEND/cforge-backend/.env` (git-ignored, not tracked): added `CFORGE_AI_ENABLED=true` and `GEMINI_API_KEY`.
- Not changed: `Start-CForge-Env.ps1`, application code, tests.

Earlier passes (unchanged since the completion pass):
- `ai/AiTutorService.java`, `ai/AiInteractionLog.java`, `ai/GeminiClient.java`
- `progress/LearningService.java`
- backend tests: `AiFilterTestSetsTest`, `AiInteractionRecordsTest`, `AiLiveEvaluationTest`, `AssistanceIsolationTest`, `AiTutorServiceTest`, `LabRunEventTest`, `FormalAssessmentServiceTest`
- `supabase/lab_engagement.sql`, `supabase/test/20_integrity_checks.sql`, `supabase/test/90_cleanup_synthetic.sql`
- frontend: `engine/c/explain.ts`, `components/Visualizer.tsx`, `components/speech.ts`, `pages/Workspace.tsx`, `pages/Labs.tsx`, `state/visitStats.ts`, `state/store.ts`, `services/api/types.ts`
- frontend tests: `tests/support/memoryServices.ts`, `tests/phase4.test.ts`, `e2e/visit-records.spec.ts`, `e2e/voiceover.spec.ts`
- `docs/API_CONTRACT.md`, `docs/research/AI_LIVE_EVALUATION_2026-12-03.json`
- the grading service's shared-module copies

Database changes on the designated database:
- the two migrations;
- one synthetic test account (`phase4-runtime-1@cforge-synthetic.test`), marked email-verified directly (only that row, created after the snapshot);
- that account's learning events, AI records, evaluations, drafts, sessions and settings, and one reset.

**These records are permanent.** AI records are append-only, and the student foreign key restricts deletion. The extraction lists the account for exclusion.

Outside the repository:
- extraction files, logs, backups, the rollback procedure and the test-account credentials, in the restricted folder;
- temporary tools and the isolated database, in the session's temporary folder. The isolated stack was stopped.

## 18. Remaining limitations and blockers

- **Formal assessment on the designated database: not performed.** `formal_assessment.sql` is not applied there (owner's decision). It was runtime-validated on an isolated PostgreSQL 17.12 database, not on Supabase.
- **Email verification not tested** by this procedure. The test account was marked verified directly. One verification email went to the reserved synthetic domain and will bounce.
- **Fallback after a filter rejection** was not observed live in this pass. It is technically validated.
- **Speech:** an instrumented engine was used, so no audio was verified. Arrow and animation timing was not measured in the real-system run.
- **Reinforcement-check refusal, verification records and Integrated Challenge records** were not reachable with a fresh account on the designated database. They are technically validated.
- **AI answer quality:** borderline Level 2 wording; the unhelpful `revisit` answer without a graded attempt; generic Level 1 hints without a diagnosis. The filter is lexical and is not proof of non-disclosure.
- **`Start-Frontend.ps1` serves a pinned older revision** (`72ade57`), not this branch. Using it would serve an outdated frontend.
- **The launcher reads `GEMINI_API_KEY` only from `.env`.** The key is now in `.env` (git-ignored).
- **Logs:** the backend's start-up log is in a separate console window and was not captured.
- **Live AI harness:** `AiLiveEvaluationTest` needs a case file that is not kept, because it would contain reference answers.
- **Rate limits** are in memory and reset on restart (unchanged).
- **Still open:** D12 (challenge narration and AI), FR-DIAG-05 (D14), FR-RM-15, the foundational-item flag, D21, D24, D27.

## 19. Required documentation corrections (not edited; Proposal, SRS, SDD and RRL unchanged)

1. **FR-VO-07 (D8):** define Medium short narration:
   - one or two sentences per step, about 30 words at most;
   - what the line does and the significant change, with no repeated general explanation;
   - Easy keeps detailed narration;
   - speech starts on Play, and a step advances only when its narration ends.
2. **FR-AI-05/06:** responses may name operators and library functions conceptually and may use names and numbers from the curated activity guidance, never code, expressions, statements, answers or expected outputs. Filtering is a safeguard, not a guarantee.
3. **FR-AI-11 (D28):** AI records are metadata only (fields in the data dictionary). Raw questions and responses are not retained by default.
4. **FR-AI scope:** visualizer narration is generated locally and is not AI assistance subject to the AI filter.
5. **Hard practice assistance (owner's decision):** state that the AI service is not used on any Hard task, and that Hard Task 1 offers one predefined (rule-based) Level 1 hint.
6. **FR-VIS-08 / FR-VO-08 (D29):** recorded as per-visit counts with a visit ID, one record per visit, recovered after an interrupted visit. They are engagement indicators, not competency measures.
7. **FR-PG-10:** laboratory engagement is recorded separately (`lab_left`, `lab_run`) and never counts as competency evidence.
8. **Speech failure (D30):** on a reported failure, playback stops on the current step, a notice is shown, and Play replays that step; there is no automatic retry or skip.
9. **Data handling and extraction:**
   - add the "ai" record category and release labels per event;
   - synthetic test accounts are identified by the reserved domain and listed for exclusion;
   - pilot and formal research records are separated by study dates and the external participant mapping;
   - mastery is derived from events, not stored.
10. **Deployment and runbook:**
    - `formal_assessment.sql` must be applied to the designated database before the formal pre-assessment, after a controlled extraction;
    - the frontend launcher should build the current release, not a pinned older revision.
11. **Under D9 (deferred D8 correction):**
    - FR-EXE-04 and UC AF3 interpreter limits: 200,000 steps; a 256 KiB heap with `NULL` beyond it; 10,000 output characters; 1,200 recorded steps with a notice;
    - FR-EXE-09 `timedOut`.
12. **Under D1/D7:**
    - Appendix C Table C-1 lists "Fill in the function body" for SO 1.2 and "Arguments in, value out" for SO 1.3 only;
    - drop the shared-experiment note;
    - 18 experiments for 17 playgrounds.

## 20. Overall Phase 4 readiness

| Requirement / decision | Status |
|---|---|
| FR-VO-07 short Medium narration (D8) | implemented; technically validated; runtime-validated (instrumented speech) |
| FR-VO-01–03 speech failure (D30) | implemented; technically validated; runtime-validated (instrumented speech) |
| FR-AI-05/06 filter | implemented; technically validated; live answers accepted, none rejected in this pass |
| FR-AI-08 no AI where not allowed | implemented; runtime-validated (no AI call on any Hard task, Hard tutor, verification, invalid levels, free text, locked activities). Formal: isolated runtime only. Reinforcement checks: technically validated only |
| FR-AI-11 AI records (D28) | implemented; **runtime-validated on the designated database** |
| FR-VIS-08, FR-VO-08 visit records (D29) | implemented; **runtime-validated on the designated database**, incl. offline, close, refresh, no duplicates |
| FR-PG-10 laboratory engagement | implemented; **runtime-validated on the designated database**; no effect on the learner model |
| FR-FAM formal separation, refusals, reset preservation | implemented; technically validated; **runtime-validated on an isolated database only** |
| Controlled extraction | runtime-validated on the designated database (formal queries not applicable) and on the isolated database (all categories) |
| Researcher validation of any item | none |

Phase 4 is complete in code and in the running system connected to the designated database, except:
- formal assessment on that database: not applied by decision;
- the items in §18.

Before the formal pre-assessment:
1. Run a controlled extraction, then apply `formal_assessment.sql` to the designated database.
2. Have the researchers review the short narration, the AI answers in `PHASE4_RUNTIME_2026-12-03.json` and `AI_LIVE_EVALUATION_2026-12-03.json`, and the corrections in §19.

No commit or push was made. Phase 5 was not started.
