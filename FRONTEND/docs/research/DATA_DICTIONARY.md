# CForge data dictionary (research data)

Scope: what CForge stores that the study may use, where it is, who reports it, and how far it can be trusted.
Schema files: `BACKEND/cforge-backend/supabase/*.sql`. DTO types: `FRONTEND/src/services/api/types.ts`.
Status: technically implemented. Not yet reviewed by the researchers.

## 1. Record categories (D3)

| Category | What | Where | Reset |
|---|---|---|---|
| Active operational | Events after the student's last `progress_reset`; current drafts; evaluations | `app.progress_events`, `app.drafts`, `app.evaluations` | Hidden from the student and the engine after a reset |
| Historical retained | Events before the last `progress_reset`; drafts copied into the reset record (`retainedDrafts`); evaluations | Same tables (never deleted by the app) | Kept |
| Formal | Formal assessment sessions and records | `app.formal_assessment_sessions`, `app.formal_assessment_records` | Never touched |
| AI audit | One metadata record per hint or tutor request (once `ai_interactions.sql` is applied) | `app.ai_interactions` | Never touched (append-only) |
| Unavailable | Drafts and evaluations deleted by resets made before this release | — | Only the `archivedEvents` count in those reset records remains |

Deleting a **student row** still cascades to that student's operational tables (existing schema, `on delete cascade`).
Formal tables use `on delete restrict`, so a student with formal records cannot be deleted. No retention period is set
by CForge (not decided; see the Phase 1 report).

## 2. Tables

### app.students
`id` (uuid, the only identifier exported for research), `display_name`, `email`, `password_hash`, `email_verified`,
`created_at`. **Personal data: never exported.** Participant mapping happens outside CForge.

### app.progress_events (append-only learning log)
`id`, `student_id`, `ts` (server time, strictly increasing per student; `timestamptz` in the database, served by the API with exactly three fraction digits since Phase 6, B6-08: the stored values were never affected), `schema_version` (1), `type`, `payload` (jsonb).

| type | Written by | Key payload fields |
|---|---|---|
| `attempt` | server (E1) | `activityId`, `objective`, `difficulty`, `kind`, `context` (server-derived), `remediationId` (server-derived), `clientContext` (audit, only when the browser's differed), `submissionNo`, `passed`, `compiled`, `testsPassed/Total`, `checksPassed/Total` (rubric criteria, mandatory and supplementary, satisfied / applicable on this submission: the CAR evidence; 0/0 = no criteria recorded, left out of CAR), `passedSkills`, `failedSkills`, `diagnosis`, `traceAccuracy`, `predictions` (trace and memory: `{ correct, prompts }`, server-measured, for execution tracing accuracy; absent before Phase 5), `timedOut` (FR-EXE-09: a test run hit the step limit), `code`, `assistance`, `clientRequestId`, `clientSubmittedAt`*, `responseMs`*, `submissionHash`, `duplicateOf`, `evaluationId` |
| `diagnostic_response` | server (E2) | `run` (1 + retakes since the last reset), `itemId`, `objective`, `subSkills`, `correct`, `skipped`, `response` |
| `quickcheck_response` | server (E2) | `remediationId`, `itemId`, `subSkill`, `correct`, `response` |
| `assist` | server (hints T1, tutor T2) or client (narration, reference, visualizer) | `activityId`, `kind`, `level`, `source` |
| `diagnostic_completed`, `diagnostic_reset` | client (P2) | as typed in `ProgressEventPayloads` |
| `activity_opened` | client (P2) | `activityId`, `visitId`* (optional UUID of this visit; at most one `activity_opened` is stored per visit id) |
| `activity_left` | client (P2) | `activityId`, `activeMs`*, `visitId`* (UUID of the visit; the server stores **one** `activity_left` per visit id and silently drops a repeat), `recovered`* (`true` when the record was saved in the browser and sent on a later page load because the first send failed, the page was closed or reloaded), `viewer`* (optional: `runs` of Run & Visualize on this visit, `stepsViewed` = distinct steps shown in the latest run, `stepsTotal` of that run, `maxStep` = furthest step reached, 1-based; FR-VIS-08), `playback`* (optional: presses of `play`, `pause`, `replay`, `narratedSteps` = step explanations read to the end, `speechErrors` = voice-over failures reported by the browser; FR-VO-08). Counted in the browser for one visit (D29) and sent once when the student leaves; integers 0–100000, any other field refused. **Engagement indicators, never competency evidence** |
| `lab_run` | client (P2) | `module`, `experimentId`, `prediction`* (optional, at most 300 characters: what the student typed before the first run of a visit, FR-PG-04; free text, so it may contain anything the student typed; formative only, never changes a status, FR-PG-10) |
| `lab_left` | client (P2); `lab_engagement.sql` applied to the designated database on 3 December 2026 | `module` (`functions`, `pointers`, `params`), `experimentId`, `activeMs`*, `visitId`*, `recovered`*, `viewer`*, `playback`* (same rules as `activity_left`). One laboratory visit. **Engagement only**: no activity, no assist event, never read by mastery, adaptation or any status (FR-PG-10). Before the migration the server refuses it (422) and the browser drops it |
| `progress_reset` | server (P5) | `archivedEvents`, `archivedDrafts`, `retainedDrafts` (never returned by the API) |

\* measured by the browser; listed in `provenance.clientFields`.

**Provenance** (`payload.provenance`, from this release on): `reportedBy` (`server` or `client`), `clientFields` (fields
of a server event whose values came from the browser), `versions` = `{ software, engine, content, release, model,
thresholds }` (`FRONTEND/src/adaptive/versions.ts`; software from `CFORGE_SOFTWARE_VERSION`). Events recorded before
this release have no provenance; treat their client-originated fields as client-reported.

**Trust:** server-derived fields (grading results, context, remediation id, diagnostic run, timestamps) are computed on
the server from the student's own log. Client-reported fields and client events can be wrong or manipulated by a
determined student and should be analysed as such.

### app.evaluations
`id` (= `attempt.payload.evaluationId`), `student_id`, `evaluation` (full `EvaluationDTO`, includes hidden-test results),
`created_at`. Kept across resets from this release on.

### app.drafts
Current code per activity (`student_id`, `activity_id`, `code`, `updated_at`). Operational only; copied into the reset record at a reset.

### app.formal_assessment_sessions (migration `formal_assessment.sql`; not applied to the designated database; tested on an isolated test database)
`id`, `student_id`, `phase` (`pre`/`post`), `form_id`, `form_version` (stamped at start), `status`
(`authorized`, `in_progress`, `completed`, `void`; `expired` is computed from `expires_at`), `authorized_at`,
`authorized_by` (a label, not a person's name, recommended), `valid_from`, `expires_at`, `started_at`, `finished_at`,
`finish_reason`, `notes`. One live session per student and phase.

### app.ai_interactions (migration `ai_interactions.sql`; applied to the designated CForge database on 3 December 2026; append-only by triggers)
One row per hint (T1) or tutor question (T2) that passed the grading service's checks, whether or not the AI service was
called (FR-AI-11, FR-AI-08). **Metadata only (D28): no question text, no guidance text sent to the AI service, no AI
response text.**

| Column | Meaning |
|---|---|
| `id` | record id |
| `student_id` | CForge account UUID (`on delete restrict`); participant mapping happens outside CForge |
| `assist_event_id` | the `assist` event of the request (same student) |
| `kind` | `hint` or `ask` (tutor question) |
| `question` | tutor questions only: which of the four fixed questions (`now`, `why`, `revisit`, `connect`); students cannot type free text |
| `activity_id` | the activity |
| `difficulty` | `easy`, `medium`, `hard`, `challenge` (derived on the server from the activity id) |
| `level` | hints only: hint level 1–3 |
| `provider_called` | the AI service was called |
| `model` | AI model, when called |
| `outcome` | `accepted` (AI text shown), `rejected` (filter refused it), `unavailable` (no answer), `not_called` |
| `reason` | filter rule: `length`, `link`, `phrase`, `code`, `operator`, `identifier`, `number`, `level3_question`; or why no call was made: `disabled`, `no_context`, `context_too_long`, `busy`, `daily_limit`, `hard_activity` (Hard activities never use the AI service); `no_response` when the AI service gave no answer |
| `fallback` | `true` when the rule-based text was shown instead of AI text (every outcome except `accepted`) |
| `release_id` | activity release in use (`RELEASE_ID`) |
| `created_at` | server time |

Requests refused before that point (formal session active, verification try, Hard activity, level above the cap, rate
limit) produce no row and never reach the AI service. Access: row level security on, no privileges for `public`,
`anon` or `authenticated`; only the backend (database owner) writes. UPDATE, DELETE and TRUNCATE are refused by
triggers, for the backend's own role too. Trust: server-recorded.

Until the migration is applied (and if a write fails), the backend writes the same metadata to its log, one line per
request: `ai_interaction student=<uuid> event=<uuid> kind=<hint|ask> question=<...> activity=<id>
difficulty=<...> level=<n|null> called=<bool> outcome=<...> reason=<...> fallback=<bool> release=<id>`. At start-up it
logs once whether the table was found.

### app.formal_assessment_records (append-only by trigger)
`id`, `session_id`, `student_id`, `task_id`, `submission_no` (1, 2, … per task), `submission` (jsonb as sent),
`evaluation` (full grading result), `score_satisfied`, `score_applicable` (tests + mandatory concept checks; provisional
reading of the rubric, D10), `form_version`, `client_request_id`, `provenance`, `received_at` (server time).

## 3. Identifiers and versions

| Identifier | Current value | Meaning |
|---|---|---|
| `ENGINE_VERSION` | engine-2026.12.7 | adaptive rule implementation and indicator definitions (Phase 6 completion: diagnosis only (PHASE6_BUG_FIXES.md B6-14, B6-15): when every test fails, a test tag is named only if a failed diagnostic criterion or the trace agrees; the trace comparison names a static local made ordinary (1.5.lifetime) and a parameter never used (1.2.use-params). Scores, completion, CAR, indicator definitions, thresholds and the adaptive rules are unchanged. Earlier engine-2026.12.6, Phase 6: diagnosis corrections only (B6-01 to B6-07 and B6-11): no concept diagnosis for code that does not compile, a cause named before the runtime error it produced, printf format slips and one-byte allocations no longer misdiagnosed, the 1.4-E5 signature criterion and the harness void-use as 1.4.void-result evidence, an untagged non-diagnostic criterion reported without a sub-skill. Scores, completion, CAR, indicator definitions, thresholds and the adaptive rules are unchanged. Earlier engine-2026.12.5, Phase 5 completion pass: CAR from the criteria recorded on each submission, the verification gate leaves missing criterion evidence undecided, diagnosis uses the authored checks only, reinforcement pools only from tagged activities (no top-up), RTA exhaustion reasons; earlier engine-2026.12.4, Phase 5: ARC before the first success, the eleven supplementary indicators as defined, RTA over the unseen near-transfer check of a reinforcement cycle (D6), CAR over rubric criteria only (D10), the first completed skill-check run (D15); earlier engine-2026.12.3, Phase 2: Table A-2 transitions, R3, R5, R6, reserved verification). The adaptive rules themselves did not change in 2026.12.4 |
| `MODEL_VERSION` | pdm-appendixB-2026.12-1 | prerequisite dependency model: SRS Appendix B, genuine prerequisites and sequencing gates, all gates enabled, gates not satisfied by the skill check |
| `THRESHOLDS_VERSION` | thresholds-2026.12-provisional-2 | the fixed provisional thresholds (values unchanged from -1; a regression reinforcement now ends on one unseen independent success) |
| `RELEASE_ID` | initial-207-hard-selected-1-substituted-1 | activity release: 207 of the 345 authored activities: E1–E3 and M1–M3 of each objective (with three substitutions of the same objective and difficulty: 3.7-E4 for 3.7-E1, 1.4-E5 for 1.4-E3, 2.4-E5 for 2.4-E3; `SUBSTITUTED` in `release.ts`; the replaced activities stay authored and unpublished), and three of its five authored Hard activities, arranged as Hard Task 1 (practice) and Hard Tasks 2 and 3 (verification, reserved). The selection per objective is `HARD_SELECTION` in `FRONTEND/src/content/release.ts` and the table in PHASE3_REPORT.md §7. Earlier values: `initial-207-hard-selected-1` (Phase 3 to the Phase 5 completion pass, no substitutions), `initial-207-reserved-h2h3-provisional` (Phase 3, H1 practice, H2 and H3 reserved), `all-345-reserved-h4h5-provisional` (Phase 2) |
| `CONTENT_VERSION` | 2026.12.4 | activity bank and laboratories; 2026.12.4 (Phase 6, B6-16) tags 1.5-M1's static-local criterion 1.5.lifetime (was 1.5.local-scope); no activity, criterion, level or test changed; 2026.12.3 (final Phase 5 corrections) revises 1.4-E2 (void starter), 1.8-E3 (shadowing defect) and 3.7-M3 (NULL case), adds criteria to 1.4-E2, 1.4-E5, 1.8-E2, 1.8-E3, 1.8-H1 and reviewed tags, giving criteria on all 207 released activities; 2026.12.2 adds rubric criteria to 206 of the 207 released activities and the reviewed sub-skill tags (earlier: 2026.12.1, 2026.11.1). Attempts of different content versions carry different criteria: the recomputation flags them |
| form `version` | per form | formal assessment form |
