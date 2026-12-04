-- SYNTHETIC test data for the separate TEST project (D13). No real people: every account uses the reserved domain
-- cforge-synthetic.test, and the password hash is not a usable password (accounts for these rows are made through the
-- app's own sign-up when a test needs to sign in). Refuses to run without the test-project marker.
do $$ begin
  if to_regclass('app.test_environment') is null or not exists (select 1 from app.test_environment where marker = 'cforge-test-project') then
    raise exception 'Not a CForge test project (app.test_environment marker missing). Nothing was written.';
  end if;
end $$;

insert into app.students(id, display_name, email, password_hash, email_verified) values
  ('00000000-0000-4000-8000-000000000001', 'Synthetic Student 1', 'synthetic1@cforge-synthetic.test', 'synthetic-not-a-password', true),
  ('00000000-0000-4000-8000-000000000002', 'Synthetic Student 2', 'synthetic2@cforge-synthetic.test', 'synthetic-not-a-password', true),
  ('00000000-0000-4000-8000-000000000003', 'Synthetic Student 3', 'synthetic3@cforge-synthetic.test', 'synthetic-not-a-password', true)
on conflict (id) do nothing;

-- Student 1: some operational history, then a reset (historical events stay in the log before the reset record)
insert into app.progress_events(id, student_id, ts, type, payload) values
  ('00000000-0000-4000-8001-000000000001', '00000000-0000-4000-8000-000000000001', '2026-11-02T08:00:00Z', 'diagnostic_response',
   '{"run":1,"itemId":"synthetic","objective":"1.1","subSkills":[],"correct":true,"skipped":false,"response":{"kind":"skip"},"provenance":{"reportedBy":"server","synthetic":true}}'),
  ('00000000-0000-4000-8001-000000000002', '00000000-0000-4000-8000-000000000001', '2026-11-02T08:05:00Z', 'progress_reset',
   '{"archivedEvents":1,"archivedDrafts":0,"retainedDrafts":[],"provenance":{"reportedBy":"server","synthetic":true}}')
on conflict (id) do nothing;

-- Student 2 and 3: formal sessions with the TECHNICAL FIXTURE forms (not research instruments). Student 2's is open
-- now for 2 hours; student 3's is a pre-test authorized in the past and expired.
select app.authorize_formal_session('00000000-0000-4000-8000-000000000002', 'pre', 'FIXTURE-A', 'synthetic-setup', now() - interval '1 minute', now() + interval '2 hours', 'synthetic')
where not exists (select 1 from app.formal_assessment_sessions where student_id = '00000000-0000-4000-8000-000000000002' and phase = 'pre' and status <> 'void');
select app.authorize_formal_session('00000000-0000-4000-8000-000000000003', 'pre', 'FIXTURE-B', 'synthetic-setup', now() - interval '3 days', now() - interval '2 days', 'synthetic')
where not exists (select 1 from app.formal_assessment_sessions where student_id = '00000000-0000-4000-8000-000000000003' and phase = 'pre' and status <> 'void');
