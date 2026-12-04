# Formal pre/post assessment: researcher guide (step by step)

For the researchers who run the formal pre-test and post-test inside CForge. It describes what CForge does and how to
operate it. It does not set the study's methodology: participant selection, consent, form assignment, scoring rules
and the handling of incomplete sessions are the researchers' decisions (FORMAL_ASSESSMENT.md, "Recommendations for
decision").

**Current status (4 December 2026):**
- **No validated research form exists.** Only the technical fixture forms `FIXTURE-A` and `FIXTURE-B` exist. They are
  not research instruments, and the server refuses them outside a test environment.
- **Tested on synthetic accounts only.** Every step below was run on an isolated test database with synthetic
  accounts (`phase6-evidence/formal-guide-results.txt`, `formal-results.txt`).
- **Not run on the designated research database.** `formal_assessment.sql` has not been applied there; applying it
  needs separate approval.

## 0. What CForge provides, and what it does not
- **Provides:**
  - sessions that exist only when a researcher authorizes them, for one student, one phase (pre or post), one form and
    one time window;
  - while a session is in progress, the student sees only the assessment: no hints, AI, scores, diagnosis or expected
    output, only compiler and runtime messages;
  - append-only records of every submission, kept apart from the learning data, which they do not affect.
- **Does not provide:**
  - a researcher dashboard or researcher role in the app;
  - consent records, participant codes or names;
  - automatic form assignment;
  - final scores under the study's rubric.
- **Where researchers work:** in the Supabase SQL editor of the database in use, with the statements of
  `BACKEND/cforge-backend/supabase/extraction/formal_researcher_queries.sql` (F1–F7). Students are identified by their
  CForge UUID. Mapping UUIDs to participant codes happens outside CForge, under the study's own procedure.

## 1. One-time preparation (before the study)
1. **Approvals:** applying `supabase/formal_assessment.sql` to the designated research database. Rehearse first on the
   test database (TEST_DATABASE.md §6).
2. **A validated research form** loaded into the grading service, with its approval record. `validateForm` refuses an
   unvalidated form, bank activities, bank reference solutions and unpassable tasks.
3. **Written rules, set before the study:**
   - the form assignment (FORMAL_ASSESSMENT.md §2, e.g. counterbalanced A/B);
   - the window length per sitting;
   - what happens to incomplete sessions (§3 there);
   - the scoring rule (§4 there).
4. **A role label for each researcher,** e.g. `researcher-1`. It is stored as `authorized_by`; never use a name.
5. **A UUID ↔ participant-code list,** kept outside CForge according to the study's data-protection procedure.

## 2. Before each sitting
1. **Find the account (F1).** Replace `<participant-registered-email>` with the address the participant registered.
   - Expect exactly one row, with `email_verified = true`.
   - `synthetic = true` marks a test account, which is never a participant.
   - No row means no account with that address: ask the participant to check the address they registered with.
   - Record the `student_id` (UUID) against the participant code, outside CForge.
2. **Authorize the session (F2, writes).** Fill in the student UUID, `pre` or `post`, the form id, your role label,
   and the window.
   - The window covers only the supervised sitting, for example 09:00–10:30 with an explicit `+08` offset.
   - Each student can have only one live session per phase. A second authorization of the same phase fails with
     `formal_sessions_one_per_phase` until the first is voided (F5).
   - Keep the note free of personal data.
3. **Check it (F3).** The session shows `effective_status = not_yet_open` before the window and `authorized` once it is
   open.

## 3. During the sitting
- **Signing in:** the participant signs in to CForge as usual. While the window is open, the authorized session is
  offered, and starting it moves the session to `in_progress`.
- **Refused starts:**
  - before the window: `FORMAL_SESSION_NOT_YET_OPEN`;
  - after it: `FORMAL_SESSION_EXPIRED`;
  - a student without an authorization sees nothing formal at all.
- **While the session is in progress:**
  - the backend refuses learning events, drafts, resets, evaluations, items, hints and AI (`403
    FORMAL_ASSESSMENT_ACTIVE`), and each refusal is logged;
  - each submission is stored at once;
  - a reload or a dropped connection returns the student to the assessment.
- **At the end of the window:** no more submissions are accepted. Tasks without a submission stay without one.
- **Monitoring:** F3 shows the session's status and number of submissions at any time.

## 4. After the sitting
1. **Unused authorizations (F4):** these are listed as `open_unused`, `not_yet_open` or `expired_unused`. Apply the
   study's written rule.
2. **Voiding a session (F5, writes),** for a session authorized in error, or under the incomplete-session rule. Give a
   reason without personal data.
   - The function refuses an empty reason.
   - It raises an error, changing nothing, for a wrong id, a completed session or one already void (B6-17), so a
     mistake is never silent.
   - Submissions already made stay, linked to the void session. The same phase can then be authorized again (F2).
3. **Completed sessions (F6):** synthetic test accounts are excluded automatically.
4. **Results for export (F7):** one row per completed session and task, with:
   - the last submission (which, because late submissions are refused, is the last inside the window);
   - its criteria score `score_satisfied / score_applicable`;
   - the number of submissions.
   Export as CSV. Tasks without a submission have no row; the form defines the full task list.

## 5. Tables and fields
| Table | Field | Meaning |
|---|---|---|
| `app.formal_assessment_sessions` | `id` | session UUID |
| | `student_id` | CForge student UUID |
| | `phase` | `pre` or `post` |
| | `form_id`, `form_version` | the form, and the version the student took |
| | `status` | `authorized`, `in_progress`, `completed`, `void` (F3 adds `not_yet_open` and `expired` from the window) |
| | `authorized_by`, `authorized_at` | role label and time of authorization |
| | `valid_from`, `expires_at` | the window |
| | `started_at`, `finished_at`, `finish_reason` | `student`, `expired`, `researcher` or `void` |
| | `notes` | free text, without personal data |
| `app.formal_assessment_records` (append-only) | `session_id`, `student_id`, `task_id`, `submission_no` | one row per submission, numbered per task |
| | `submission` | the submitted code or prediction |
| | `evaluation` | the full grading result (criteria, tests) |
| | `score_satisfied`, `score_applicable` | the provisional criteria score (D10) |
| | `form_version`, `provenance` | versions in force (engine, content, release) |
| | `received_at` | server time of receipt |

## 6. Full extraction for analysis
- **Use the controlled extraction:** `supabase/extraction/controlled_extraction.sql`, query 5, which has two result
  sets (sessions `_q05a`, records `_q05b`). Follow CONTROLLED_EXTRACTION.md: one read-only transaction, the counts of
  query 8 recorded in the extraction log, and synthetic accounts identified by query 7 and excluded.
- **Do not alter the records:** keep every submission for audit. The formal records are never part of the learning
  event log, so recomputing the learning indicators does not read them.

## 7. Mapping to the study
- **CForge's score:** `score_satisfied / score_applicable` per submission is provisional (D10). The study's rubric, once
  written and validated by the instructor, maps onto these criteria.
- **Before use, the researchers decide:**
  - the mapping;
  - inter-rater agreement;
  - the treatment of incomplete sessions;
  - the equivalence of forms A and B (FORMAL_ASSESSMENT.md §5).
- **What the export holds:** UUIDs, never names. Linking them to participant codes and to consent records happens
  outside CForge.

## 8. Do not
- Run F2 or F5 on the designated research database before `formal_assessment.sql` has been approved and applied there.
- Use a fixture form, or a synthetic account, for a participant.
- Put names, student numbers or other personal data in `authorized_by`, `notes` or a void reason.
- Delete or edit formal records.
