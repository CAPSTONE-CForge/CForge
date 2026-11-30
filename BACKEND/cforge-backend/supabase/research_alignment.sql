-- Apply to existing CForge databases before running the research-aligned backend.
alter table app.progress_events drop constraint if exists progress_events_type_check;
alter table app.progress_events add constraint progress_events_type_check check(type in ('attempt','assist','diagnostic_response','diagnostic_completed','diagnostic_reset','quickcheck_response','lab_run','activity_opened','activity_left','progress_reset'));
-- Keep the full event log; API only returns resets and events after the last reset.
-- Remove obsolete user-editable threshold settings without touching other preferences.
update app.student_settings set settings = settings - 'thresholds' where settings ? 'thresholds';
