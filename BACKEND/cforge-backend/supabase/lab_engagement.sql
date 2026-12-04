-- Laboratory engagement records (FR-PG-10 supplementary evidence; decision D29). NON-DESTRUCTIVE: replaces the event-type
-- check on app.progress_events with the same list plus 'lab_left' (one record per visit of a laboratory experiment:
-- visualizer runs, steps viewed, playback presses, narration completed and voice-over failures). No row is changed or
-- deleted; every existing row already satisfies the new check, which PostgreSQL verifies when it is added. Safe to run
-- twice. Until it is applied, the backend refuses lab_left (422) and everything else keeps working.
-- Laboratory records are engagement indicators only: never competency evidence (FR-PG-10).

begin;
alter table app.progress_events drop constraint if exists progress_events_type_check;
alter table app.progress_events add constraint progress_events_type_check check(type in (
  'attempt','assist','diagnostic_response','diagnostic_completed','diagnostic_reset','quickcheck_response',
  'lab_run','activity_opened','activity_left','progress_reset','lab_left'));
commit;
