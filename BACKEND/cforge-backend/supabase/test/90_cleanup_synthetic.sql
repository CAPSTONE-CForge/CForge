-- Removes the SYNTHETIC rows from the separate TEST project, and nothing else (D13). Refuses to run without the
-- test-project marker. Rows are selected only by the reserved synthetic domain; real data, if a test project ever
-- held any, is never matched. Formal records are append-only, so their trigger is switched off for this transaction
-- only, on the test project only.
begin;
do $$ begin
  if to_regclass('app.test_environment') is null or not exists (select 1 from app.test_environment where marker = 'cforge-test-project') then
    raise exception 'Not a CForge test project (app.test_environment marker missing). Nothing was deleted.';
  end if;
end $$;

create temporary table synthetic_students on commit drop as
  select id from app.students where email like '%@cforge-synthetic.test';

alter table app.formal_assessment_records disable trigger formal_records_no_change;
delete from app.formal_assessment_records where student_id in (select id from synthetic_students);
alter table app.formal_assessment_records enable trigger formal_records_no_change;
delete from app.formal_assessment_sessions where student_id in (select id from synthetic_students);
-- AI interaction records (ai_interactions.sql), append-only like formal records: same treatment, only if applied
do $$ begin
  if to_regclass('app.ai_interactions') is not null then
    alter table app.ai_interactions disable trigger ai_interactions_no_change;
    delete from app.ai_interactions where student_id in (select id from synthetic_students);
    alter table app.ai_interactions enable trigger ai_interactions_no_change;
  end if;
end $$;
-- operational tables cascade from students (existing schema)
delete from app.students where id in (select id from synthetic_students);
commit;
