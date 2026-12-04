-- AI interaction records (SRS FR-AI-11, FR-AI-08; decision D28). ADDITIVE ONLY: creates one table, one index, one function
-- and one trigger; changes and deletes nothing that exists. Safe to run twice. Tested first on a local PostgreSQL engine
-- (see docs/research/PHASE4_REPORT.md) before the designated CForge database.
--
-- Metadata only (D28): no student question text (students choose one of four fixed questions, recorded as `question`),
-- no curated guidance text and no AI response text. Students are referenced by their CForge account UUID; mapping it to
-- a participant code happens outside CForge. Rows reference students with ON DELETE RESTRICT and cannot be changed or
-- deleted (append-only trigger), like formal records (D3: no permanent deletion during development).

create table if not exists app.ai_interactions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references app.students(id) on delete restrict,
  assist_event_id uuid,                                   -- the `assist` event of this hint or tutor question
  kind text not null check (kind in ('hint','ask')),
  question text check (question in ('now','why','revisit','connect')),   -- tutor questions only
  activity_id text,
  difficulty text check (difficulty in ('easy','medium','hard','challenge')),
  level int check (level between 1 and 3),                -- hints only
  provider_called boolean not null,                       -- the AI service was called
  model text,                                             -- AI model, when called
  outcome text not null check (outcome in ('accepted','rejected','unavailable','not_called')),
  reason text,                                            -- filter rule that rejected it, or why no call was made
  fallback boolean not null,                              -- the rule-based text was shown instead of AI text
  release_id text,                                        -- activity release in use (RELEASE_ID)
  created_at timestamptz not null default now()
);
create index if not exists ai_interactions_student on app.ai_interactions(student_id, created_at);

alter table app.ai_interactions enable row level security;
revoke all on app.ai_interactions from public;
do $$ begin
  -- Supabase's API roles: no access at all (the backend connects as the database owner)
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on app.ai_interactions from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on app.ai_interactions from authenticated'; end if;
end $$;

create or replace function app.ai_interactions_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'AI interaction records are append-only';
end $$;
drop trigger if exists ai_interactions_no_change on app.ai_interactions;
create trigger ai_interactions_no_change before update or delete on app.ai_interactions
  for each row execute function app.ai_interactions_append_only();
-- TRUNCATE bypasses row triggers: refuse it too, so the records stay append-only for every application role.
drop trigger if exists ai_interactions_no_truncate on app.ai_interactions;
create trigger ai_interactions_no_truncate before truncate on app.ai_interactions
  for each statement execute function app.ai_interactions_append_only();
