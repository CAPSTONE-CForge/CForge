-- Initializes a SEPARATE Supabase TEST project (D13). Run in that project's SQL editor only.
-- Order: this file, then the schema files listed below (unchanged, in this order), then 10_synthetic_data.sql.
--   1. supabase/student_learning_state.sql
--   2. supabase/research_alignment.sql
--   3. supabase/password_reset.sql
--   4. supabase/email_verification.sql
--   5. supabase/formal_assessment.sql
-- The marker table below is what the cleanup script and the database integrity tests look for: they refuse to run on
-- a database without it, so they cannot touch production or the shared development database by mistake.
create schema if not exists app;
create table if not exists app.test_environment (
  marker text primary key check (marker = 'cforge-test-project'),
  created_at timestamptz not null default now(),
  note text
);
insert into app.test_environment(marker, note) values ('cforge-test-project', 'Separate test project; synthetic data only')
on conflict (marker) do nothing;
alter table app.test_environment enable row level security;
revoke all on app.test_environment from anon, authenticated;
