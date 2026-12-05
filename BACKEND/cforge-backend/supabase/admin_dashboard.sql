-- Optional CForge admin dashboard support. Apply once to the database before enabling admin access.
-- The dashboard never connects to Supabase from the browser; requests go through the authenticated backend.
alter table app.students add column if not exists disabled_at timestamptz;

create table if not exists app.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_student_id uuid not null,
  action text not null check (action in ('disable_account','restore_account','reset_progress','delete_account')),
  target_student_id uuid not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_log_created_at on app.admin_audit_log(created_at desc);
create index if not exists admin_audit_log_target on app.admin_audit_log(target_student_id, created_at desc);

create or replace function app.admin_audit_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'admin audit records are append-only';
end $$;
drop trigger if exists admin_audit_log_no_change on app.admin_audit_log;
create trigger admin_audit_log_no_change before update or delete on app.admin_audit_log
  for each row execute function app.admin_audit_append_only();
drop trigger if exists admin_audit_log_no_truncate on app.admin_audit_log;
create trigger admin_audit_log_no_truncate before truncate on app.admin_audit_log
  for each statement execute function app.admin_audit_append_only();

alter table app.admin_audit_log enable row level security;
revoke all on app.admin_audit_log from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on app.admin_audit_log from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on app.admin_audit_log from authenticated'; end if;
end $$;
