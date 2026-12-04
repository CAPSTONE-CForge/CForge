-- CONTROLLED EXTRACTION (D3). Read-only: run before any reset, migration or retention change, with the service role,
-- in a READ ONLY transaction. Exports no names, emails, password hashes, session tokens or verification/reset tokens:
-- students are identified by their CForge UUID only; mapping a UUID to a participant code happens outside CForge,
-- under the study's own procedure. Procedure: docs/research/CONTROLLED_EXTRACTION.md.
--
-- Record categories (D3):
--   active      operational events after the student's last progress_reset (what the adaptive engine uses now)
--   historical  operational events before the last progress_reset, and drafts retained in a reset record
--   formal      formal assessment sessions and records (separate tables; never reset)
--   ai          AI interaction records: metadata only (D28; separate table; never reset)
--   unavailable data the earlier releases deleted at a reset (drafts and evaluations before this release); only the
--               counts written in those reset records remain, reported by query 4

begin transaction read only;

-- 1. Operational events with their category. Export to CSV. `release_id` and `reported_by` come from the event's
--    provenance (null for events recorded before version stamps existed). Keep research data on one release and use the
--    study's dates to separate pilot testing from the research period (D22). Visit records (activity_left, lab_left)
--    are client-reported engagement indicators, not competency evidence (D29); lab_left exists only once
--    lab_engagement.sql is applied.
with last_reset as (
  select student_id, max(ts) as ts from app.progress_events where type = 'progress_reset' group by student_id
)
select e.id as event_id, e.student_id, e.ts, e.type,
       case when lr.ts is null or e.ts > lr.ts then 'active' when e.type = 'progress_reset' and e.ts = lr.ts then 'active' else 'historical' end as category,
       e.payload #>> '{provenance,versions,release}' as release_id, e.payload #>> '{provenance,reportedBy}' as reported_by,
       e.payload - 'retainedDrafts' as payload
from app.progress_events e left join last_reset lr on lr.student_id = e.student_id
order by e.student_id, e.ts;

-- 2. Drafts retained by reset records (historical).
select e.student_id, e.ts as reset_at, d->>'activityId' as activity_id, d->>'updatedAt' as updated_at, d->>'code' as code, 'historical' as category
from app.progress_events e, jsonb_array_elements(coalesce(e.payload->'retainedDrafts', '[]'::jsonb)) d
where e.type = 'progress_reset'
order by e.student_id, e.ts;

-- 3. Evaluations (full grading results; referenced by attempt events through payload->>'evaluationId').
select v.id as evaluation_id, v.student_id, v.created_at, v.evaluation from app.evaluations v order by v.student_id, v.created_at;

-- 4. What earlier resets deleted (unavailable): reset records without retained drafts, with the counts they kept.
select e.student_id, e.ts as reset_at, (e.payload->>'archivedEvents')::int as archived_events,
       'drafts and evaluations from before this reset were deleted by the release then in use' as note, 'unavailable' as category
from app.progress_events e where e.type = 'progress_reset' and not (e.payload ? 'retainedDrafts')
order by e.student_id, e.ts;

-- 5. Formal sessions and records (formal). Only when supabase/formal_assessment.sql has been applied.
select s.id as session_id, s.student_id, s.phase, s.form_id, s.form_version, s.status, s.authorized_at, s.valid_from, s.expires_at,
       s.started_at, s.finished_at, s.finish_reason, 'formal' as category
from app.formal_assessment_sessions s order by s.student_id, s.phase;
select r.id as record_id, r.session_id, r.student_id, r.task_id, r.submission_no, r.received_at, r.score_satisfied, r.score_applicable,
       r.form_version, r.submission, r.evaluation, r.provenance, 'formal' as category
from app.formal_assessment_records r order by r.student_id, r.session_id, r.task_id, r.submission_no;

-- 6. AI interaction records (ai). Only when supabase/ai_interactions.sql has been applied. Metadata only: no student
--    question, no curated text, no AI response is stored (D28).
select a.id as interaction_id, a.student_id, a.created_at, a.assist_event_id, a.kind, a.question, a.activity_id, a.difficulty,
       a.level, a.provider_called, a.model, a.outcome, a.reason, a.fallback, a.release_id, 'ai' as category
from app.ai_interactions a order by a.student_id, a.created_at;

-- 7. Synthetic test accounts (development and runtime testing, emails on the reserved domain @cforge-synthetic.test).
--    UUIDs only. Exclude every record of these accounts from research datasets; they are not participants.
select s.id as student_id, s.created_at, 'synthetic' as category
from app.students s where s.email like '%@cforge-synthetic.test' order by s.created_at;

-- 8. Counts for the extraction log (compare with the exported files).
select 'events' as what, count(*) from app.progress_events
union all select 'evaluations', count(*) from app.evaluations
union all select 'drafts (current)', count(*) from app.drafts
union all select 'students', count(*) from app.students
union all select 'synthetic test accounts', count(*) from app.students where email like '%@cforge-synthetic.test';

commit;
