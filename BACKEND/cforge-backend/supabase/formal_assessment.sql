-- Formal Assessment Mode (SRS FR-FAM-01 to FR-FAM-15). ADDITIVE ONLY: creates new tables and functions; changes and
-- deletes nothing that exists. Apply first to the separate Supabase TEST project (docs/research/test-database.md);
-- applying it to the shared or production database needs separate approval.
--
-- Formal records are kept apart from app.progress_events, so they never enter the adaptive engine, and Reset Learning
-- Progress (DELETE /api/v1/progress) does not touch them. Rows reference students with ON DELETE RESTRICT, so a student
-- with formal records cannot be deleted by accident.
--
-- Sessions are authorized by the researchers with app.authorize_formal_session (run in the SQL editor with the service
-- role); CForge has no researcher role or dashboard. Consent, participant mapping, questionnaires and statistics are
-- handled outside CForge.

create table if not exists app.formal_assessment_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references app.students(id) on delete restrict,
  phase text not null check (phase in ('pre','post')),
  form_id text not null,
  form_version text,
  status text not null default 'authorized' check (status in ('authorized','in_progress','completed','void')),
  authorized_at timestamptz not null default now(),
  authorized_by text not null,
  valid_from timestamptz not null default now(),
  expires_at timestamptz not null,
  started_at timestamptz,
  finished_at timestamptz,
  finish_reason text check (finish_reason in ('student','expired','researcher','void')),
  notes text,
  check (expires_at > valid_from)
);
-- one live (not void) session per student and phase; a voided session can be replaced by a new authorization
create unique index if not exists formal_sessions_one_per_phase on app.formal_assessment_sessions(student_id, phase) where status <> 'void';

create table if not exists app.formal_assessment_records (
  id uuid primary key,
  session_id uuid not null references app.formal_assessment_sessions(id) on delete restrict,
  student_id uuid not null references app.students(id) on delete restrict,
  task_id text not null,
  submission_no integer not null check (submission_no > 0),
  submission jsonb not null,
  evaluation jsonb not null,
  score_satisfied integer not null check (score_satisfied >= 0),
  score_applicable integer not null check (score_applicable >= score_satisfied),
  form_version text,
  client_request_id uuid,
  provenance jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  unique (session_id, task_id, submission_no)
);
create unique index if not exists formal_records_request on app.formal_assessment_records(session_id, client_request_id) where client_request_id is not null;
create index if not exists formal_records_student on app.formal_assessment_records(student_id, received_at);

alter table app.formal_assessment_sessions enable row level security;
alter table app.formal_assessment_records enable row level security;
revoke all on app.formal_assessment_sessions, app.formal_assessment_records from anon, authenticated;

-- Records are append-only: no updates or deletes through the application connection.
create or replace function app.formal_records_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'formal assessment records are append-only';
end $$;
drop trigger if exists formal_records_no_change on app.formal_assessment_records;
create trigger formal_records_no_change before update or delete on app.formal_assessment_records
  for each row execute function app.formal_records_append_only();

-- Researcher operations (service role / SQL editor only).
create or replace function app.authorize_formal_session(p_student uuid, p_phase text, p_form text, p_authorized_by text,
  p_valid_from timestamptz, p_expires_at timestamptz, p_notes text default null) returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into app.formal_assessment_sessions(student_id, phase, form_id, authorized_by, valid_from, expires_at, notes)
  values (p_student, p_phase, p_form, p_authorized_by, p_valid_from, p_expires_at, p_notes) returning id into v_id;
  return v_id;
end $$;

-- Revokes an authorization that is not completed (unused, not yet open, expired, or interrupted). A completed session
-- cannot be voided, and a wrong id, an already void or a completed session raises an error instead of doing nothing
-- silently, so the researcher always knows whether the revocation took effect (Phase 6, PHASE6_BUG_FIXES.md B6-17).
-- Records already submitted stay (append-only) and stay linked to the void session.
create or replace function app.void_formal_session(p_session uuid, p_reason text) returns void language plpgsql as $$
begin
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'give a reason for voiding formal session %', p_session;
  end if;
  update app.formal_assessment_sessions set status = 'void', finish_reason = 'void', finished_at = coalesce(finished_at, now()),
    notes = concat_ws(' | ', notes, 'void: ' || p_reason)
  where id = p_session and status in ('authorized', 'in_progress');
  if not found then
    raise exception 'formal session % was not voided: it does not exist, is completed, or is already void', p_session;
  end if;
end $$;

revoke all on function app.authorize_formal_session(uuid, text, text, text, timestamptz, timestamptz, text) from public, anon, authenticated;
revoke all on function app.void_formal_session(uuid, text) from public, anon, authenticated;
