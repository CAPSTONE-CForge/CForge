-- Read-only data integrity checks. Every query must return ZERO rows. SELECT only; they expect every migration in
-- docs/research/TEST_DATABASE.md to be applied (formal assessment, AI interaction records, laboratory engagement). The
-- automated DatabaseIntegrityTest runs them only on a test project. Each query is preceded by a "-- check:" line
-- naming it; the test splits on those lines.

-- check: formal records belong to the session's student
select r.id from app.formal_assessment_records r join app.formal_assessment_sessions s on s.id = r.session_id where r.student_id <> s.student_id;

-- check: formal records were received inside their session window
select r.id from app.formal_assessment_records r join app.formal_assessment_sessions s on s.id = r.session_id
where s.started_at is null or r.received_at < s.started_at or r.received_at > s.expires_at + interval '5 minutes';

-- check: submission numbers per task have no gaps
select session_id, task_id from app.formal_assessment_records group by session_id, task_id having max(submission_no) <> count(*);

-- check: at most one live session per student and phase
select student_id, phase from app.formal_assessment_sessions where status <> 'void' group by student_id, phase having count(*) > 1;

-- check: completed sessions have start and finish times in order
select id from app.formal_assessment_sessions where status = 'completed' and (started_at is null or finished_at is null or finished_at < started_at);

-- check: no formal data inside the learning event log
select id from app.progress_events where type not in ('attempt','assist','diagnostic_response','diagnostic_completed','diagnostic_reset','quickcheck_response','lab_run','activity_opened','activity_left','progress_reset','lab_left');

-- check: attempts recorded since provenance stamping carry server provenance
select id from app.progress_events where type = 'attempt' and payload ? 'provenance' and payload->'provenance'->>'reportedBy' <> 'server';

-- check: event types only the client reports are labelled as client-reported (assist can come from either side)
select id from app.progress_events where type in ('lab_run','lab_left','activity_opened','activity_left','diagnostic_completed','diagnostic_reset')
  and payload ? 'provenance' and payload->'provenance'->>'reportedBy' <> 'client';

-- check: one diagnostic answer per item per run (run numbers restart after a progress reset, so count per reset epoch)
with e as (
  select student_id, type, payload,
         count(*) filter (where type = 'progress_reset') over (partition by student_id order by ts) as epoch
  from app.progress_events
)
select student_id, payload->>'itemId', payload->>'run', epoch from e
where type = 'diagnostic_response' and payload ? 'run'
group by student_id, payload->>'itemId', payload->>'run', epoch having count(*) > 1;

-- check: every attempt recorded with provenance (this release on) points at a stored evaluation; a reset keeps them
select e.id from app.progress_events e
where e.type = 'attempt' and e.payload ? 'provenance'
  and not exists (select 1 from app.evaluations v where v.id = (e.payload->>'evaluationId')::uuid);

-- check: one visit record per visit id (D29)
select student_id, type, payload->>'visitId' from app.progress_events
where type in ('activity_left','lab_left') and payload ? 'visitId' group by student_id, type, payload->>'visitId' having count(*) > 1;

-- check: AI records point at an assist event of the same student (D28)
select a.id from app.ai_interactions a
where a.assist_event_id is not null and not exists (select 1 from app.progress_events e where e.id = a.assist_event_id and e.student_id = a.student_id and e.type = 'assist');

-- check: AI records are consistent: a call has a model, "not_called" made no call, the AI text was shown only when accepted
select id from app.ai_interactions
where (provider_called and model is null) or (outcome = 'not_called' and provider_called)
   or (outcome in ('accepted','rejected','unavailable') and not provider_called) or (fallback = (outcome = 'accepted'));
