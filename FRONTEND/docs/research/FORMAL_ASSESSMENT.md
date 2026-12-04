# Formal Assessment Mode: technical infrastructure and recommendations (D2)

Step-by-step operation for the researchers (authorize, check, void, export; statements F1–F7): FORMAL_RESEARCHER_GUIDE.md.

**Status:** technical infrastructure implemented and tested with **technical fixture forms only**. No research form exists
(SRS 2.5). The fixtures (`FIXTURE-A`, `FIXTURE-B`) are **not research instruments** and are refused unless the grading
service runs with `CFORGE_ALLOW_FIXTURE_FORMS=true` (test environments). The recommendations below are for the
researchers to decide; nothing here changes the study's methodology.

## What is implemented
| Requirement | Implementation |
|---|---|
| FR-FAM-01/02 | Formal pre/post sessions inside CForge, separate from the diagnostic; regular students are never prompted (no session, no notice) |
| FR-FAM-03 | A session exists only when the researchers authorize it (`app.authorize_formal_session`), for one student, phase and form, inside a time window |
| FR-FAM-04/05/13 | Forms are server-only (`content/formal/`); `validateForm` rejects bank ids, bank reference solutions, duplicate ids, unpassable tasks, and "validated" without an approval record |
| FR-FAM-06 | Editor, Run (output only), Submit, compiler and runtime messages |
| FR-FAM-07/08/12 | While in progress: the app shows only the assessment; the backend refuses events, drafts, reset, evaluations, items, hints and AI (`403 FORMAL_ASSESSMENT_ACTIVE`), each refusal logged (`FORMAL_GUARD`); no AI call can be made |
| FR-FAM-09/10 | The student sees compiler and runtime messages only (no score, diagnosis, hints, expected output) |
| FR-FAM-11/15 | Records in `app.formal_assessment_records`, never in the event log: no effect on the learner model, profiles, paths or difficulty; a reset does not touch them |
| FR-FAM-14 | No consent or participant fields |

## Recommendations for decision

### 1. Researcher authorization of sessions
Recommended: the researchers authorize each session in the Supabase SQL editor with
`app.authorize_formal_session(student, phase, form, label, valid_from, expires_at)`, shortly before the supervised
sitting, with a window that covers only that sitting (e.g. 90 minutes). `authorized_by` holds a role label (e.g.
`researcher-1`), not a name. Alternative: a batch script from a roster of CForge UUIDs (still outside the app).
Consequence: no researcher role or dashboard is added (SRS 2.3); authorization is auditable in the session table.

### 2. Form assignment
Recommended: counterbalancing (half of the participants take A as pre-test and B as post-test, the other half the
reverse), assigned by the researchers from a list generated before the study (random assignment within the section).
CForge stores the form per session; it does not choose. Alternative: same form for all (A pre, B post), simpler but
confounds form difficulty with time. Consequence: the comparison is valid only if A and B are shown equivalent (5).

### 3. Interrupted or incomplete sessions
Implemented behaviour: code typed is kept in the browser until the session ends; a reload or a dropped connection
returns to the assessment; every submission is stored at once; a session past `expires_at` closes (no more
submissions), and tasks without a submission stay without one. Recommended policy for the researchers: (a) an
interruption inside the window: the student continues; (b) the window ends: the session is recorded as incomplete and
the researchers decide, per a rule written before the study, whether to void it (`app.void_formal_session`) and
authorize a new one, or to score what was submitted. Since Phase 6 (B6-17), `app.void_formal_session` refuses an empty reason and raises an error, changing nothing, for a wrong id, a completed session or one already void. Consequence: the rule must be the same for every participant and
reported.

### 4. Scoring
Implemented (provisional, D10): per submission, `satisfied / applicable` criteria, where criteria are the task's tests
and its mandatory concept checks. Recommended for the study: score each task on its **last submission inside the
window**, keep all submissions for audit, and have the instructor rubric (when written) map to these criteria. Tracing
tasks are scored on lines matched. Consequence: the rubric and its mapping need instructor validation and an agreement
check between raters before use.

### 5. Establishing equivalence of forms A and B
CForge checks **structural** equivalence only (`equivalenceProblems`: same objective, task type, difficulty,
integrated/single and transfer counts, same feedback setting). Recommended: instructor review of content validity and
difficulty for each pair of tasks, a pilot with students who are not participants, and comparison of pilot score
distributions before marking a form `validated` with an approval record. Consequence: until then, no form can run
outside a test environment.
