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
-- Same-browser and cross-device continuation (forgot-password hand-off). The browser that asked for the reset keeps a
-- random request id; only its SHA-256 hash is stored here. The waiting tab polls with it to learn that the password was
-- changed (it is then asked to sign in), and only a link opened with the same id (the same browser) gets a session.
alter table app.password_resets add column if not exists request_hash varchar(64);
create index if not exists password_resets_request_idx on app.password_resets(request_hash);
