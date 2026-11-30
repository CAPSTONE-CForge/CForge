alter table app.students add column if not exists email_verified boolean not null default false;
create table if not exists app.email_verifications (
 token_hash varchar(64) primary key,
 student_id uuid not null references app.students(id) on delete cascade,
 email text not null,
 sent_at timestamptz not null default now(),
 expires_at timestamptz not null,
 used_at timestamptz,
 invalidated_at timestamptz
);
create index if not exists email_verifications_student_sent_idx on app.email_verifications(student_id,sent_at desc);
alter table app.email_verifications enable row level security;
revoke all on app.email_verifications from anon, authenticated, public;
