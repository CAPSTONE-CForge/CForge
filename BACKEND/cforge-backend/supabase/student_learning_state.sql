create schema if not exists app;
create table if not exists app.students (
 id uuid primary key, display_name text not null, email text not null unique check(email=lower(email)),
 password_hash text not null, created_at timestamptz not null default now(), demo jsonb
);
create table if not exists app.sessions (
 id uuid primary key, student_id uuid not null references app.students(id) on delete cascade,
 expires_at timestamptz not null
);
create index if not exists sessions_student_idx on app.sessions(student_id);
create table if not exists app.student_settings (
 student_id uuid primary key references app.students(id) on delete cascade, settings jsonb not null
);
create table if not exists app.progress_events (
 id uuid primary key, student_id uuid not null references app.students(id) on delete cascade,
 ts timestamptz not null, schema_version integer not null default 1 check(schema_version=1),
 type text not null check(type in ('attempt','assist','diagnostic_response','diagnostic_completed','diagnostic_reset','quickcheck_response','lab_run','activity_opened','activity_left','progress_reset')),
 payload jsonb not null, unique(student_id,ts)
);
create table if not exists app.drafts (
 student_id uuid not null references app.students(id) on delete cascade, activity_id text not null,
 code text not null, updated_at timestamptz not null, primary key(student_id,activity_id)
);
create table if not exists app.evaluations (
 id uuid primary key, student_id uuid not null references app.students(id) on delete cascade,
 evaluation jsonb not null, created_at timestamptz not null default now()
);
create index if not exists evaluations_student_idx on app.evaluations(student_id,created_at);
alter table app.students enable row level security;
alter table app.sessions enable row level security;
alter table app.student_settings enable row level security;
alter table app.progress_events enable row level security;
alter table app.drafts enable row level security;
alter table app.evaluations enable row level security;
revoke all on app.students,app.sessions,app.student_settings,app.progress_events,app.drafts,app.evaluations from anon, authenticated;
