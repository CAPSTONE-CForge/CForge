-- FORMAL ASSESSMENT: RESEARCHER OPERATIONS (Phase 6). Step-by-step use: docs/research/FORMAL_RESEARCHER_GUIDE.md.
-- Run in the Supabase SQL editor with the service role, only after supabase/formal_assessment.sql has been applied to
-- that database (separate approval for the designated research database). Replace each <placeholder>, including the
-- angle brackets, before running a statement. Statements F2 and F5 write; every other statement only reads.
-- CForge identifies students by their UUID only. Mapping a UUID to a participant code happens outside CForge, under
-- the study's own procedure; nothing here stores consent, participant codes or names.

-- F1. Identify the CForge account a participant registered (the address the participant gives the researcher).
--     Expect exactly one row with email_verified = true. synthetic = true marks a test account: never a participant.
select id as student_id, email_verified, created_at, email like '%@cforge-synthetic.test' as synthetic
from app.students where email = lower(trim('<participant-registered-email>'));

-- F2. Authorize one session (WRITES). One live session per student and phase: a second authorization of the same
--     phase fails with formal_sessions_one_per_phase until the first is voided (F5). <form-id> must be a validated
--     research form (none exists yet); FIXTURE-A and FIXTURE-B are refused outside a test environment.
--     <role-label> is a role such as researcher-1, not a name. The window should cover only the supervised sitting.
select app.authorize_formal_session('<student-uuid>', '<pre|post>', '<form-id>', '<role-label>',
  timestamptz '<valid-from, e.g. 2027-01-15 09:00+08>', timestamptz '<expires-at, e.g. 2027-01-15 10:30+08>',
  '<optional note without personal data>') as session_id;

-- F3. Check one student's sessions with the status the application enforces now. effective_status:
--     not_yet_open (before valid_from), authorized (open, not started), in_progress, expired (window over, not
--     finished: no further submissions are accepted), completed (the student finished), void (revoked).
select id as session_id, phase, form_id, form_version, status,
       case when status in ('authorized', 'in_progress') and expires_at <= now() then 'expired'
            when status = 'authorized' and valid_from > now() then 'not_yet_open'
            else status end as effective_status,
       authorized_by, authorized_at, valid_from, expires_at, started_at, finished_at, finish_reason, notes,
       (select count(*) from app.formal_assessment_records r where r.session_id = s.id) as submissions
from app.formal_assessment_sessions s where student_id = '<student-uuid>' order by phase, authorized_at;

-- F4. Authorizations that were never used: not started and either still open, not yet open, or expired. Candidates
--     for revocation (F5) after the sitting, under the study's written rule.
select s.id as session_id, s.student_id, s.phase, s.form_id, s.valid_from, s.expires_at,
       case when s.expires_at <= now() then 'expired_unused' when s.valid_from > now() then 'not_yet_open' else 'open_unused' end as state
from app.formal_assessment_sessions s where s.status = 'authorized' order by s.expires_at;

-- F5. Revoke (void) a session that is not completed (WRITES). Raises an error, and changes nothing, for a wrong id, a
--     completed session or one already void, or an empty reason. Submissions already made stay, linked to the void
--     session. Afterwards the same phase can be authorized again (F2).
select app.void_formal_session('<session-uuid>', '<reason, e.g. authorized in error>');

-- F6. Completed sessions (research accounts only: synthetic test accounts are excluded).
select s.id as session_id, s.student_id, s.phase, s.form_id, s.form_version, s.started_at, s.finished_at, s.finish_reason,
       (select count(*) from app.formal_assessment_records r where r.session_id = s.id) as submissions
from app.formal_assessment_sessions s
where s.status = 'completed'
  and not exists (select 1 from app.students x where x.id = s.student_id and x.email like '%@cforge-synthetic.test')
order by s.student_id, s.phase;

-- F7. Results per completed session and task, for export (CSV). One row per task: the last submission (submissions
--     after expires_at are refused, so this is the last one inside the window, as FORMAL_ASSESSMENT.md §4 recommends),
--     its criteria score, and the number of submissions. All submissions stay in app.formal_assessment_records for
--     audit (controlled_extraction.sql query 5). Scoring and the rubric mapping are the researchers' decision.
--     Tasks without any submission have no row; the form defines the full task list.
select s.student_id, s.id as session_id, s.phase, s.form_id, s.form_version, last.task_id,
       last.submission_no as last_submission_no, cnt.submissions, last.score_satisfied, last.score_applicable,
       last.received_at as last_received_at
from app.formal_assessment_sessions s
join lateral (select r.task_id, count(*) as submissions from app.formal_assessment_records r
              where r.session_id = s.id group by r.task_id) cnt on true
join lateral (select r.* from app.formal_assessment_records r where r.session_id = s.id and r.task_id = cnt.task_id
              order by r.submission_no desc limit 1) last on true
where s.status = 'completed'
  and not exists (select 1 from app.students x where x.id = s.student_id and x.email like '%@cforge-synthetic.test')
order by s.student_id, s.phase, last.task_id;
