create table if not exists app.password_resets (
 token_hash varchar(64) primary key,
 student_id uuid not null references app.students(id) on delete cascade,
 email text not null,
 sent_at timestamptz not null default now(),
 expires_at timestamptz not null,
 used_at timestamptz,
 invalidated_at timestamptz
);
create index if not exists password_resets_student_idx on app.password_resets(student_id);
create table if not exists app.password_reset_requests (
 id bigint generated always as identity primary key,
 email_hash varchar(64) not null,
 requested_at timestamptz not null default now()
);
create index if not exists password_reset_requests_email_idx on app.password_reset_requests(email_hash,requested_at);
alter table app.password_resets enable row level security;
alter table app.password_reset_requests enable row level security;
revoke all on app.password_resets, app.password_reset_requests from public, anon, authenticated;
