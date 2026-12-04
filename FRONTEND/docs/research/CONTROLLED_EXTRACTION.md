# Controlled extraction procedure (D3)

Purpose: retrieve research-relevant records **before** any reset of the database, migration, or retention change, so no
historical record is lost. Read-only. Performed on the designated CForge database on 3 December 2026, before the Phase 4
migrations and again after them (files and log in access-restricted storage outside the repository; Phase 4 report).

Script: `BACKEND/cforge-backend/supabase/extraction/controlled_extraction.sql`.

## When
- Before applying any migration to the shared or production database.
- Before any operation that could delete rows (none is planned; deletions need separate approval).
- At the end of each study phase, as agreed by the researchers.

## Who and how
1. A researcher authorized by the study (not the student-facing app) opens the Supabase SQL editor of the target
   project with the service role. Record date, time, project, operator label and purpose in the extraction log.
2. Run the script. It opens a `READ ONLY` transaction; nothing can be changed.
3. Export each result to CSV (one file per query, named `YYYYMMDD_<project>_<query>.csv`).
4. Run query 8 (counts) and write the counts in the extraction log; check them against the row counts of the files.
   Queries 5 and 6 read tables created by migrations: skip a query whose table does not exist yet (before
   `formal_assessment.sql` or `ai_interactions.sql` is applied), otherwise the transaction stops at that query.
5. Store the files in the study's protected storage, never in the repository, never in chat or email.
6. Mapping CForge UUIDs to participant codes happens outside CForge, under the study's own procedure.
7. To recompute the indicators from the export (FR-CCA-12), run the recomputation on the query 1 and query 7 files,
   with the study's measurement window: [RECOMPUTATION.md](RECOMPUTATION.md). It reads files only. Check the synthetic
   file by its header (`student_id, created_at, category`), not its number: the Phase 4 extraction files were numbered
   differently (synthetic accounts in `_q08.csv`). Write the output next to the extraction, in a new folder; exit code 2
   means the evidence checks found a problem (for example events without a version stamp, or attempts evaluated under
   another content version, whose rubric criteria differ), listed at the top of `RECOMPUTATION_LOG.txt`. Query 1 must
   include the events before a student's progress reset (category `historical` or `active`): the research values count
   the window's evidence on both sides of a reset (RECOMPUTATION.md, "Progress resets").

## What is exported
| Query | Category | Contents |
|---|---|---|
| 1 | active / historical | every learning event, labelled by category (`retainedDrafts` removed from the payload), with `release_id` and `reported_by` taken from its provenance |
| 2 | historical | drafts retained in reset records |
| 3 | active / historical | stored evaluations |
| 4 | unavailable | resets made before this release: what was lost (drafts, evaluations) and the event count kept |
| 5 | formal | formal sessions and records (only once `formal_assessment.sql` is applied). **Two statements, so two result sets:** sessions, then records. Export them as `_q05a` (sessions) and `_q05b` (records); every later result set is one position further on in a tool that numbers result sets |
| 6 | ai | AI interaction metadata (only once `ai_interactions.sql` is applied): kind, fixed question, activity, difficulty, hint level, AI service called, model, outcome, rejection reason, fallback, release, time. No question, guidance or response texts exist to export (D28) |
| 7 | synthetic | UUIDs of synthetic test accounts (reserved domain `@cforge-synthetic.test`): exclude all their records from research datasets |
| 8 | — | counts for the log (including the number of synthetic test accounts) |

Reading the export:
- **Release and pilot data (D22).** Keep the analysed records on one `release_id`. Pilot-testing records and formal
  research records live in the same tables; separate them by the study's own dates (and by the participant mapping,
  which is outside CForge). CForge does not label an account or an event as pilot or research.
- **Visit records** (`activity_left`, `lab_left`, with `viewer`/`playback` counts) are client-reported engagement
  indicators, one per visit id (D29). They are not competency measurements. `recovered: true` marks a record sent on a
  later page load.
- **Formal records** (query 5) are separate from operational records, mastery and adaptation, and survive learning
  resets.

Never exported: names, emails, password hashes, sessions, verification and reset tokens, settings.

## Limits
- Before this release, a reset deleted drafts and evaluations. Those are **unavailable**; query 4 lists where.
- Events before this release carry no provenance or version stamps.
- Runs so far (Phase 4 report): the designated CForge database (PostgreSQL 17.12), before and after the Phase 4
  migrations, with the formal queries skipped (`formal_assessment.sql` is not applied there); an isolated PostgreSQL
  17.12 test database with formal pre/post records, where every query returned its category; and a local engine
  (PGlite) where a write inside the transaction was refused.
- Phase 6 (4 December 2026): run on the isolated PostgreSQL 17 test cluster after the formal pre/post runtime test:
  - read-only transaction, 9 result sets for 8 queries, with query 5 giving two;
  - no email, password hash or token hash in any result;
  - the formal sessions and records present;
  - the test student listed in the synthetic-account result (`phase6-evidence/formal-results.txt`, checks 58–62).
  
  The same events were recomputed with the normal exclusion and with test-only inclusion
  (`phase6-evidence/recompute-*-LOG.txt`). The script was not changed in Phase 6. **Not run on the designated database
  in Phase 6**, because no migration or reset was planned there.
