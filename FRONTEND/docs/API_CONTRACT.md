# CForge API Contract (v1)

> **Draft — to be agreed with the backend team.** Nothing here is final until the backend team accepts it. The tests' in-memory server (`tests/support/memoryServices.ts`) implements this draft.

> **Draft changes for the team leader's items (2026-11-30)**, to agree before the backend builds them:
> - **Item 4a (done in the frontend):** thresholds are fixed and never come from the student. P7 carries none; §6 lists the values the server's lock check must use.
> - **Item 3:** password reset, change password and edit name: new endpoints A9–A12 (“Password and profile”), new error code `WRONG_PASSWORD`.
> - **Item 12:** idempotent evaluation (`clientRequestId`, `clientSubmittedAt` on E1) and newest-wins drafts (`updatedAt` on P4).
> - **Item 13:** AI tutor: `source` on tutor answers and hints, 429 on T1/T2.
> - **Independent (after item 7):** new `assist` kinds `tutor` (written by T2, returned as `event`), `narration` and `reference` (posted by the client); `AttemptPayload.assistance.help`; the visualizer counts only on predict activities (§4).
> - **Item 11:** evidence records: response time (`activeMs` on E1), identical resubmissions (`submissionHash`, `duplicateOf`), opening and leaving an activity (P2), and a reset record that P5 keeps.
> - **Item 4b:** the verification rule (§6) changes how Demonstrated Competency is reached; new fixed thresholds `verificationActivities`, `verificationMaxSubmissions`, `verificationCar`; `hardForDemonstrated` stays only for compatibility. No new endpoint and no refusal.
> - **Item 6:** rules R4, R14 and R12 (§6); T1 refuses levels above the engine's `hintCap`; T2 refuses during verification; new fixed thresholds `reinforceRoundPasses`, `reinforceRoundMax`, `remediationCycles`; Hard practice allows a Level 1 hint (Table 15).
> - **Item 8:** the catalog gains `challenges` and `challengeCategories` (integrated challenges IC-1 to IC-5, Table 18); C2 and E1 accept their ids (`IC-1a` … `IC-5c`); the lock check covers them (R10).
> - **Item 1:** outlined in §8; its details follow the proposal and are added before it is built.

For the backend team (Spring Boot + Supabase PostgreSQL). The frontend talks only to this API. Point it at your server in `FRONTEND/.env`:

```
VITE_API_BASE_URL=https://your-backend.example   # origin only; the client adds /api/v1
```

- **Source of truth for every type:** [`FRONTEND/src/services/api/types.ts`](../src/services/api/types.ts). The DTO names below match it exactly.
- **Contract version:** `v1`. Base path `/api/v1`. Every event carries `schemaVersion: 1`; the catalogue carries `version`.
- **Ownership:** the database schema is yours. This document only says what the API must return.

---

## 0. Open decision — where grading runs

Grading means two things:
- running the student's C code in CForge's interpreter and comparing it with the reference solution;
- diagnosing the weak sub-skill from compiler and runtime diagnostics, tagged tests, concept checks, trace divergence and signature mismatch.

In the frontend this is defined by these DOM-free TypeScript modules:

| Module | What it does |
|---|---|
| `FRONTEND/src/engine/c/` | the C-subset interpreter |
| `FRONTEND/src/engine/grading/` | `grade()` for submissions, `gradeItem()` for skill-check items, diagnosis, harness |
| `FRONTEND/src/content/server.ts` | entry point that bundles content + graders |
| `FRONTEND/src/adaptive/` | the pure adaptive engine (see §6) |

**Where grading runs in API mode is the backend team's decision.** The options, in no particular order:

| Option | What it means | Trade-off |
|---|---|---|
| **(a) Keep grading in the browser** for the prototype | The client grades with the modules above and sends the result. The backend stores events and serves content. | No server grading work. Reference solutions and hidden tests stay in the downloaded app, and results can be faked by a modified client. |
| **(b) The backend calls a separate grading service** | Spring Boot forwards the submission to a service that runs the grading logic and returns an `EvaluationDTO`. | Answers stay on the server. One more service to deploy and operate. |
| **(c) The backend team re-implements grading** | The interpreter, grader and diagnosis rules are rewritten in the backend's own stack. | Answers stay on the server, with a single stack. It is a large rewrite, and both implementations must give identical results. |

The endpoints below are written for options (b) and (c), where the server grades. Under option (a), `POST /evaluations` and `POST /evaluations/items` would instead accept a client-computed result. That change would need agreeing first.

Whichever option is chosen, the content can be exported with:

```
cd FRONTEND && npm run export:content
# export/catalog.public.json     → what GET /content/catalog returns
# export/activities.public.json  → what GET /content/activities/{id} returns
# export/content.server.json     → SERVER ONLY: reference solutions, hidden tests, check patterns, item answers
```

---

## 1. Conventions

| Topic | Rule |
|---|---|
| Auth | `Authorization: Bearer <JWT>` on every endpoint except register, login, verify-email, forgot password and reset password (A1, A2, A6, A9, A10). The token comes from `SessionDTO.token`. |
| Content type | JSON in and out (`application/json`). Dates are ISO-8601 strings in UTC. Server timestamps (`ts`, `updatedAt`) always have exactly three fraction digits (`…:31.000Z`, never `…:31Z`), so that comparing them as strings gives time order. The engine orders events this way (Phase 6, B6-08). |
| IDs | Student, event and evaluation ids are UUID strings. Content ids are fixed strings (`2.2-E1`, `1.4.store-return`, `d3.1a`). |
| Errors | Every non-2xx response has the body `ApiErrorBody`: `{ "error": { "code": "VALIDATION", "message": "Readable text shown to the student", "details": {} } }` |
| On 401 | The client drops the token and shows the sign-in screen. |
| On 403 `EMAIL_NOT_VERIFIED` | The client shows the Verify page and loads nothing else. |
| On 403 `ACCOUNT_DISABLED` | The client drops the token, signs out and shows "This account has been disabled. Contact your instructor." on the sign-in page (see "Admin area"). |
| CORS | Allow the frontend origin, the `Authorization` header and methods GET/POST/PUT/PATCH/DELETE (PATCH is new, for A11). Expose `Retry-After` (`Access-Control-Expose-Headers: Retry-After`) so the browser can read it on 429; the client falls back to `error.details.retryAfterSec`, then 60. |

**Error codes** (`ApiErrorCode`):

| HTTP | code | When |
|---|---|---|
| 400 | `BAD_REQUEST` | malformed JSON |
| 401 | `UNAUTHORIZED` | missing/expired token, wrong password |
| 403 | `FORBIDDEN` | e.g. a hint level not allowed at this difficulty, or grading an activity that is locked for the student (E1) |
| 404 | `NOT_FOUND` | unknown activity/item id |
| 403 | `EMAIL_NOT_VERIFIED` | any protected request from an account whose email is not verified (see “Email verification”) |
| 403 | `FORBIDDEN` | any `/admin/*` request from a user whose role is not `admin` |
| 403 | `ACCOUNT_DISABLED` | any request, including A2 sign-in, from an account an admin has disabled |
| 409 | `SELF_ACTION` | an admin tries to disable, delete or remove the admin role of their own account |
| 409 | `LAST_ADMIN` | the change would leave CForge with no enabled admin |
| 409 | `CONFLICT` | email already registered |
| 422 | `WRONG_PASSWORD` | A12: the current password is wrong (not 401, so the client keeps the student signed in) |
| 409 | `EMAIL_IN_USE` | A8: the new email belongs to another account |
| 409 | `ALREADY_VERIFIED` | A6/A8: the email is already verified |
| 429 | `RATE_LIMITED` | A5/A8/A9: too many emails; T1/T2: too many AI tutor requests. Send `Retry-After` (seconds) |
| 422 | `VALIDATION` | well-formed but invalid (wrong submission kind, skipping a quick check, posting a server-only event type) |
| 500 | `INTERNAL` | anything else |

---

## 2. Endpoints

### Auth

| # | Method & path | Request | Success | Errors | Screen |
|---|---|---|---|---|---|
| A1 | `POST /auth/register` | `RegisterRequest` | `201 RegisterResult` | 409, 422 | Create account |
| A2 | `POST /auth/login` | `LoginRequest` | `200 SessionDTO` | 401 | Sign in |
| A3 | `POST /auth/logout` | — | `204` | 401 | Settings → Sign out |
| A4 | `GET /auth/me` | — | `200 StudentDTO` | 401 | App start (restore session) |
| A5 | `POST /auth/verification/resend` | `{ "email": "…" }` | `204` (a new link is sent; older links stop working) | 401, 429 | Verify page → Resend email; link page → Resend |
| A6 | `POST /auth/verify-email` | `{ "token": "…" }` (no auth needed) | `200 { "status": "verified" }` (verifies only; signs nobody in, Phase 6 B6-12; see “Continuing after the link”) | 400 invalid, 409 already verified, 410 expired | `#/verify-email?token=…` |
| A7 | `GET /auth/verification-status` | — | `200 { "verified": boolean }` | 401, 429 (with `Retry-After`; the page waits that long) | Verify page: asked every 5 s while the tab is visible, and by “Already verified? Check now” |
| A8 | `PUT /auth/pending-email` | `{ "email": "…" }` | `204` (email replaced, a new link is sent) | 401, 409 `EMAIL_IN_USE` / `ALREADY_VERIFIED`, 422, 429 (the email is **not** changed) | Verify page → Use a different email |
| A9 | `POST /auth/password/forgot` | `{ "email": "…" }` (no auth needed) | `204`, **whether or not an account has this email** | 422, 429 | Sign in → Forgot password? |
| A10 | `POST /auth/password/reset` | `{ "token": "…", "newPassword": "…" }` (no auth needed) | `200 { "status": "ok", "session": SessionDTO }` | 400 invalid or used, 410 expired, 422 | `#/reset-password?token=…` |
| A11 | `PATCH /me` | `{ "displayName": "…" }` | `200 StudentDTO` | 401, 422 | Settings → Profile → Edit name |
| A12 | `PUT /auth/password` | `{ "currentPassword": "…", "newPassword": "…" }` | `204` | 401, 422 `WRONG_PASSWORD` / `VALIDATION` | Settings → Profile → Change password |

```jsonc
// RegisterRequest
{ "displayName": "Ana Cruz", "email": "ana@example.com", "password": "min 8 chars" }
// SessionDTO (A2 login; also inside RegisterResult)
{ "token": "<jwt>", "expiresAt": "2026-12-28T00:00:00.000Z",
  "student": { "id": "uuid", "displayName": "Ana Cruz", "email": "ana@example.com", "createdAt": "…", "emailVerified": false } }
// RegisterResult (A1). The new student is signed in but unverified.
{ "status": "pending_verification", "email": "ana@example.com", "session": { /* SessionDTO */ } }
// A6 responses: 200 { "status": "verified" } (no session) · 409 already verified · 410 expired · 400 invalid or unknown token
// A5/A8 when rate limited: 429 with header Retry-After: <seconds> and code RATE_LIMITED
```

`emailVerified` is **always** present in `StudentDTO` (A2, A4 and inside A1). The frontend treats a missing value as **not verified** when talking to the API.

`role` (`"student"` or `"admin"`) is new in `StudentDTO` (A2, A4, inside A1). Only the exact value `"admin"` shows the Admin menu; a missing value means student. The role is never changed through A11 or any student endpoint (see "Admin area").

Validation: `displayName` is non-empty, `email` is valid and stored lower-case, and `password` has at least 8 characters.

### Email verification

> Draft — to be agreed with the backend team, like the rest of this document.

**Flow.** Register (A1) → the student is signed in but unverified and sees only the Verify page → the student opens the emailed link (on any device) → the frontend route `/#/verify-email?token=…` calls A6, which verifies the address and returns no session → the browser that registered, which still holds its pending session, sees through A7 that its account is verified and opens the Dashboard with a short “Email verified” message. Until then the frontend loads no progress, content or settings. Other tabs of the same browser move on at once; the registering tab on another device notices through A7 within about 5 seconds while visible.

**Continuing after the link (Phase 6, B6-12/B6-13).** The link is not a sign-in credential. Backend requirements:

- A6 verifies **only** for a valid token: unknown, replaced, expired (24 h) or already used tokens get 400 / 410 / 409 and change nothing;
- the token is **single-use**: marked used in the same transaction that sets the student verified, so a second request answers 409;
- A6 issues **no** session. Only the original registration session continues; a browser or device that was not signed in shows “Email Verified Successfully!” and asks the student to return to the computer where they registered.

If the registering browser's session has ended (A7 answers 401), it stops waiting and shows the sign-in page with a note. If an older backend still returns a `session` from A6, a browser that did not register ignores it and signs nobody in (tested in `e2e/verify.spec.ts`).

**The frontend guard is UX only, not security.** The backend must refuse every protected request from an unverified account (content, progress, settings, evaluation, tutor: C*, P*, E*, T*) with `403` and code `EMAIL_NOT_VERIFIED`. Only A1–A8 work while unverified. When the client gets this 403 it shows the Verify page.

**Rules the frontend expects** (the backend may choose its own and report them through `Retry-After`):

| Rule | Value |
|---|---|
| Link lifetime | 24 hours, then A6 answers `410` |
| Resend cooldown | 60 seconds after the last email (`429`, `Retry-After`) |
| Hourly limit | 5 emails per hour per account, the sign-up email included (`429`, `Retry-After`) |
| New link | invalidates older unused links (A6 answers `400` for them) |
| Used link | A6 answers `409` (already verified) |
| Changing the email (A8) | only while unverified; `409 EMAIL_IN_USE` if another account has it; a new address skips the 60 s cooldown but counts toward the hourly limit; on `429` nothing changes; on success the old link stops working |

**How the email is sent: open decision** (the backend team chooses; listed in no order):

- **Supabase Auth confirmation emails.** Supabase sends the email and tracks the confirmed state; the backend reads it and fills `emailVerified`. The confirmation link must be configured to land on the frontend route below.
- **Spring Boot sends its own email** (an SMTP or email-service provider), and stores tokens and the verified flag itself.

**Link format.** The link must open the frontend route **`/#/verify-email?token=…`** (for example `https://cforge.example/#/verify-email?token=abc123`). The app uses **hash routing**: everything after `#` is the route. Some providers (Supabase confirmation links, for example) append their own tokens after a `#` (such as `#access_token=…`), which would replace the route and break it. The backend team should choose a link format that keeps the route intact, for example a token or code in the query string before the `#` that the backend exchanges, or a backend redirect that ends on `/#/verify-email?token=…`. The frontend reads only `token` from the route's query string.

### Password and profile (A9–A12)

> Draft for item 3, to be agreed with the backend team.

**Confirm password** on Create account is checked in the browser only; A1 does not change.

**Forgot password (A9).** Always answers `204` for a well-formed email, so the response never reveals whether an account exists. If one does, the server emails a reset link. The link must open the frontend route **`/#/reset-password?token=…`**, under the same hash-routing rule as the verification link (see “Link format”). Suggested rules (the backend may choose its own and report them through `Retry-After`):

| Rule | Suggested value |
|---|---|
| Link lifetime | 1 hour, then A10 answers `410` |
| Single use | a used token answers `400`; a new link invalidates older unused ones |
| Limits | 60 s between emails and 5 per hour per email address (`429`, `Retry-After`) |

**Reset (A10).** On a valid token: set the new password (at least 8 characters, else `422 VALIDATION`), mark the token used in the same transaction, end every existing session of that student (they get `401` on their next request), and issue one new session for this browser, all in one transaction. The frontend signs in with that session and opens the Dashboard with “Password changed. You are signed in.” A refused token issues **no** session. (A server that answers `204` without a session still works: the frontend then shows the sign-in page with “Password changed. Sign in with your new password.”)

**Edit name (A11).** `displayName` is trimmed and must have 1 to 60 characters, else `422 VALIDATION`. Returns the updated `StudentDTO`.

**Change password (A12).** Needs the current password: a wrong one answers `422 WRONG_PASSWORD`, never `401`, because `401` signs the student out on the client. The new password needs at least 8 characters. Whether other sessions end is the backend team's choice; the current session stays valid.

A11 and A12 are protected like every other endpoint (`401` without a session, `403 EMAIL_NOT_VERIFIED` while unverified). A9 and A10 need no session.

### Content (public: never contains reference solutions, hidden test code, item answers or check patterns)

| # | Method & path | Success | Errors | Screen |
|---|---|---|---|---|
| C1 | `GET /content/catalog` | `200 CatalogDTO` | 401 | App start; used by every page (dashboard, path, modules, objectives, integrated, analytics, diagnostic, quick check) |
| C2 | `GET /content/activities/{id}` | `200 ActivityDTO` | 401, 403 (`details.reason: RESERVED_FOR_VERIFICATION`), 404 | Workspace |

`CatalogDTO` contains:
- `modules`, `objectives` and `sequence`. Each objective carries the Prerequisite Dependency Model of SRS Appendix B
  (FR-PDM-01): `genuine` (G), `gates` (enabled sequencing gates, S) and `prereqs` (= `genuine` + `gates`, what must be
  satisfied before it opens, R9), plus `related` (the authored scope of sub-skill tags and of candidate weak
  prerequisites for remediation, R7). `dependencyModel: { version, gatesByDiagnosticFastTrack }` names the model version
  (also stamped on every event as `versions.model`) and whether a gate can be satisfied by the skill check's fast-track
  flag (FR-PDM-04; `false` by default);
- `subSkills` (with `reinforcementActivityIds` and `quickCheckItemIds`);
- `errorPatterns`;
- `activities` as `ActivitySummaryDTO[]`, which carry the sub-skill tags per test and check. Only the published release is listed: **207** of the 345 authored activities (E1–E3, M1–M3, H1–H3 per objective, `content/release.ts`, proposal 7.2.4). C2 and E1 answer `404 NOT_FOUND` for an unreleased bank activity, as for any unknown id;
- `items` (diagnostic and quick-check items, presentation only);
- `challenges` (item 8): the 15 cross-module integrated challenges `IC-1a` … `IC-5c` as `ActivitySummaryDTO`s with a `challenge` field `{ category, transfer: "near" | "far", requires, recommended }`, kept **apart from `activities`** (the 207 are unchanged), and `challengeCategories` (Table 18: id, title, required objectives, `heapRequires`, `recommended`, example).

`GET /content/activities/{id}` (C2) and `POST /evaluations` (E1) accept challenge ids like any activity id; `export:content` includes the challenges in `activities.public.json` and, with their answers, in `content.server.json` (`challenges`).

**Reserved verification activities (FR-IV-02, decision D4).** Two Hard activities per objective are reserved for
Independent Competency Verification (Hard Tasks 2 and 3 of the release, offered in that order; Hard Task 1 is the ordinary Hard practice activity. The selection and its rules are in `content/release.ts` (`HARD_SELECTION`); `content/verificationPool.ts` derives the pool from it). In the catalogue they carry
`reserved: true`, with the title replaced by a generic one and an empty `scenario`. C2 serves a reserved activity only
while it counts toward the student's verification (or after the student has seen it); otherwise it answers
`403 FORBIDDEN` with `details.reason: RESERVED_FOR_VERIFICATION`. The backend sends the student's event log with the
request to the grading service for this decision. E1 refuses a reserved activity outside verification
(`ACTIVITY_LOCKED`).

`ActivityDTO` adds the problem text, starter code, sample I/O and the visible tests. Hidden tests appear only as `{ id, name, hidden: true, isSample: false, skills }`, with no `main` or `stdin`.

Laboratory experiments are **bundled with the frontend** (their code is generated in the browser from control values). There is no labs endpoint.

### Progress (append-only event log)

| # | Method & path | Request | Success | Errors | Screen |
|---|---|---|---|---|---|
| P1 | `GET /progress/events` | — | `200 ProgressEventDTO[]` ordered by `ts`: every `progress_reset` record, then the events after the last one | 401 | App start (every page derives from it) |
| P2 | `POST /progress/events` | `{ "events": ClientEventInput[] }` | `201 ProgressEventDTO[]` | 401, 422 | Workspace (visualizer used before passing), Diagnostic (completed / retake), Labs (lab run) |
| P3 | `GET /progress/drafts` | — | `200 DraftDTO[]` | 401 | Workspace |
| P4 | `PUT /progress/drafts/{activityId}` | `{ "code": "…", "updatedAt": "…" }` | `200 DraftDTO` | 401, 404 | Workspace editor (saved about 400 ms after typing stops, and again when the browser is back online) |
| P5 | `DELETE /progress` | — | `204` | 401 | Settings → Reset progress |
| P6 | `GET /me/settings` | — | `200 SettingsDTO` (defaults if none saved) | 401 | App start |
| P7 | `PUT /me/settings` | `SettingsDTO` | `200 SettingsDTO` | 401, 422 | Settings (theme, voice), header theme toggle, sidebar collapse, visualizer voice |

- `lab_run` carries `module`, `experimentId` and, optionally, `prediction` (at most 300 characters; what the student predicted before the first run, FR-PG-04). Any other field is refused (`422`). Laboratories run only their prepared programs; no student code runs there (FR-PG-02).
- **P2 accepts only** `assist`, `diagnostic_completed`, `diagnostic_reset`, `lab_run`, `activity_opened`, `activity_left` and `lab_left` (the last only once `lab_engagement.sql` is applied; before that it answers `422 "Laboratory engagement records are not available yet."`). It answers `422` for `attempt`, `diagnostic_response`, `quickcheck_response` and `progress_reset`, which only the server writes (as a side effect of E1/E2 and P5).
- **P2 and leaving a page (item 11):** `activity_left` is often sent while the tab closes, with `fetch(..., { keepalive: true })` and the usual `Authorization` header. Accept it like any other P2 request; the body is small.
- **`activity_left` fields (FR-VIS-08, FR-VO-08):** `activityId`, `activeMs`, and optionally `viewer` = `{ runs, stepsViewed, stepsTotal, maxStep }` and `playback` = `{ play, pause, replay, narratedSteps, speechErrors }`, the visualizer and voice-over use of that visit. Each object must have exactly these keys, with integers from 0 to 100000; any other field answers `422 "Invalid activity record."`.
- **Visit ids and duplicates (D29).** `activity_opened` may carry `visitId`; `activity_left` and `lab_left` may carry `visitId` and `recovered` (boolean). `visitId` must be a UUID. The server stores **one** event per type and visit id: a repeat (in the same request or later, e.g. a `recovered` copy sent on the next page load after the first send failed) is dropped silently and the response leaves it out. The browser keeps the record of an open visit in `localStorage` (`cforge.visits.pending`) until the server accepts it; a `4xx` other than `401`, `408` and `429` drops it.
- **`lab_left` fields (FR-PG-10):** `module` (`functions`, `pointers`, `params`), `experimentId`, and optionally `activeMs`, `visitId`, `recovered`, `viewer`, `playback` (same rules as `activity_left`). Laboratory engagement only: it names no activity, writes no `assist` event and is never read by mastery, adaptation or status.
- **P4 (draft, item 12):** `updatedAt` is when the student last typed, by the browser's clock; drafts typed offline are sent when the browser is back online. **The newer draft wins:** if the stored draft has a later `updatedAt`, keep it and return it unchanged; the client then shows the returned code. Without `updatedAt` (older clients), the request always wins.
- **P5** restores the new-student state, and keeps a record of it (item 11):
  - archive the student's events (keep them for research, never return them again), then append one server event `progress_reset` with `{ "archivedEvents": <number archived> }`;
  - earlier `progress_reset` records are not archived: P1 keeps returning them, so the reset history stays visible;
  - **keep** stored evaluations (no longer deleted, D3); copy the current drafts into the reset record as `retainedDrafts` (never returned by P1) with `archivedDrafts` = their count, then clear the current drafts; **keep** settings;
  - formal assessment records are in separate tables and are never touched.
  The engine folds only the events after the last `progress_reset`, so a server that cannot archive still gives the right result if it keeps the whole log.
- **During a formal assessment session in progress**, P2, P4, P5, E1, E2, T1 and T2 answer `403 FORMAL_ASSESSMENT_ACTIVE` (see Formal assessment).
- **P7:** `DEFAULT_SETTINGS` in `types.ts` is the default (theme, voice, sidebar). `SettingsDTO` has **no `thresholds`**: students cannot change the adaptive thresholds. For compatibility with servers that still require the field, the frontend sends `thresholds` equal to the fixed values (§6); the server must **ignore** it, never store or use it, and drop any value stored earlier.

**Event envelope** (`ProgressEventDTO`):

```jsonc
{ "id": "uuid", "studentId": "uuid", "ts": "2026-11-28T03:05:14.123Z", "schemaVersion": 1,
  "type": "attempt" | "assist" | "diagnostic_response" | "diagnostic_completed" | "diagnostic_reset" | "quickcheck_response" | "lab_run"
        | "activity_opened" | "activity_left" | "lab_left" | "progress_reset",
  "payload": { /* ProgressEventPayloads[type] */ } }
```

**The server assigns `id` and `ts`.** Within a student, `ts` must be **strictly increasing** in the order events are written: add 1 ms if two writes land in the same millisecond. The adaptive engine replays events in `ts` order, comparing `ts` as strings, so `ts` is always written as `yyyy-MM-ddTHH:mm:ss.SSSZ` with three fraction digits. Before Phase 6, an event at exactly `.000` was written as `…:31Z` and sorted after `…:31.020Z` (B6-08).

### Evaluation (single write path for attempts)

| # | Method & path | Request | Success | Errors | Screen |
|---|---|---|---|---|---|
| E1 | `POST /evaluations` | `EvaluationRequest` | `201 EvaluationResponse` | 401, **403**, 404, 422 | Workspace → **Check My Skill** / Check my prediction |
| E2 | `POST /evaluations/items` | `ItemEvaluationRequest` | `201 ItemEvaluationResponse` | 401, 404, 422 | Interactive skill check; remediation Quick check |

**Backend requirement: refuse grading for a locked activity (draft).** The frontend never submits a locked activity, but a modified client could. So the server must refuse.

An activity is **locked** for a student when:
- its objective's prerequisites are not yet at Applying Independently (or one below them needs reinforcement); or
- a remediation is active and the activity is not on that remediation's current path. This includes the original challenge, which stays read-only until the remediation reaches its resume stage.

The reference behaviour is `activityAccess()` in `src/adaptive/queries.ts`, applied to the student's own event log. The tests' in-memory server enforces it before grading. How the backend evaluates it is the backend team's decision (see §0). A refused request records no event. The response is:

```json
HTTP/1.1 403 Forbidden
{ "error": { "code": "FORBIDDEN",
             "message": "Progress is paused until you develop “gets an address with &”. Only the reinforcement activities are open.",
             "details": { "reason": "ACTIVITY_LOCKED", "activityId": "1.6-E1" } } }
```

`message` is the plain-language lock reason shown to the student. `details.reason` is always `ACTIVITY_LOCKED`. The frontend's behaviour does not change: it shows the same lock reason before any request is sent.

**Offline queue and idempotency (draft, item 12).** A “Check My Skill” pressed while offline is kept in the browser and sent, in order, once the connection is back. `EvaluationRequest` gets two optional fields:

| Field | Meaning |
|---|---|
| `clientRequestId` | a UUID made by the browser when the student pressed the button. If the server already graded a request with this id for this student, it returns the stored `{ evaluation, event }` with `200` and records nothing new, so retries after a dropped connection are safe. |
| `clientSubmittedAt` | when the student pressed the button, by the browser's clock. Store it in the attempt; `ts` stays the server's time. |

Store both in the attempt payload (`AttemptPayload.clientRequestId`, `AttemptPayload.clientSubmittedAt`); the in-memory test server does. A queued submission keeps the `context` the engine gave it when the button was pressed.

The lock check (step 0) runs when the request arrives. If the activity is locked by then, the usual `403` applies, and the frontend drops the queued request and shows the reason.

**E1 server steps** (the in-memory test server does exactly this, in `tests/support/memoryServices.ts`):
0. Refuse with `403` (above) if the activity is locked for this student.
1. Load the activity. Answer `422` if `submission.kind` doesn't match: code/fix → `code`, trace → `trace`, build → `build`, memory → `memory`.
2. `submissionNo` = the number of earlier `attempt` events for this student and activity, plus 1.
3. Grade the submission into an `EvaluationDTO`. The reference behaviour is `grade()` in `engine/grading/evaluate.ts`; see §0 for where this runs.
4. `assistance = computeAssistance(events, activityId, kind)`, as in `src/services/assistance.ts` (see §4).
5. Append an `attempt` event whose payload is `AttemptPayload`, built from the evaluation. Include `code` for code submissions; it is needed to restore a challenge after remediation. Evidence fields (item 11):
   - `responseMs`: the request's `activeMs` (the time the activity was visible since it was opened or last submitted, measured by the browser), rounded and capped at 24 hours; leave it out if the request has none;
   - `submissionHash`: `submissionHash(submission)` from `src/services/submissions.ts` (line endings and trailing spaces do not count; any other change does);
   - `duplicateOf`: if an earlier attempt of this student on this activity has the same `submissionHash`, the id of the first such event. **Identical resubmissions are counted once** (proposal, Evaluation B): the attempt is still graded, recorded and returned, but the engine takes no new evidence from it.
   - `predictions` (predict activities, trace and memory): `predictionCounts(evaluation)` from `src/services/submissions.ts`, i.e. `{ correct, prompts }` = predicted output lines or memory values marked correct, and the lines or boxes the activity asked for. Used for execution tracing accuracy (FR-CCA-06); attempts recorded before this field are excluded from that indicator and counted as missing.
6. Store the evaluation, so tutor hints can refer to it by `evaluationId`.
7. Return `{ evaluation, event }`.

`context` and `remediationId` come from the client's adaptive engine. Store them as given.

**E2 server steps:**
- Grade the response. The reference behaviour is `gradeItem(item, response)` in `engine/grading/items.ts`.
- If `remediationId` is present, append `quickcheck_response`. Otherwise append `diagnostic_response`.
- A `skip` response together with a `remediationId` is `422`: the quick check cannot be skipped.
- A skill-check item of an objective whose genuine prerequisite was failed in the current run (every item of that
  prerequisite answered or skipped, at least one answered, none correct) is `403 DIAGNOSTIC_ITEM_WITHHELD`: such items are
  not presented and the objective stays Not Assessed (FR-DIAG-04).
- Return `{ correct, skipped, feedback, output?, event }`.
- `feedback` explains the idea behind the item and never states the answer.

### Tutor

| # | Method & path | Request | Success | Errors | Screen |
|---|---|---|---|---|---|
| T1 | `POST /tutor/hints` | `HintRequest` | `200 HintResponse` | 401, 403, 404 | Workspace → AI tutor → Open level n hint |
| T2 | `POST /tutor/ask` | `TutorAskRequest` | `200 TutorAnswerDTO` | 401, 403, 404 | Workspace → AI tutor quick questions |

**T1 rules:**
- Allowed levels: up to `hintCap(model, content, activityId)` in `src/adaptive/queries.ts`, computed from the student's log with the fixed thresholds: Easy 1–3, Medium 1–2, Hard practice 1 (Table 15); **none during a verification try**; **one level fewer after R4**; **Level 1 only after R14** (§6). Anything above it is `403`.
- T1 appends an `assist` event `{ activityId, kind: "hint", level, source: "student" }`, so hint use is always recorded server-side.
- The hint text never contains corrected code, a reference solution or an expected output. It can name the line number of the first mismatch, never that line's expected content.

**T2:** answers `403` for Hard activities, because tutor questions are off while working on Hard, and during a verification try (`verificationActivity()` in `queries.ts`; Table 15). Like T1, it appends an `assist` event `{ activityId, kind: "tutor", source: "student" }` and returns it in `TutorAnswerDTO.event`, so a tutor question makes the try guided.

The tests' in-memory tutor is rule-based (`tests/support/tutorRules.ts`). A future server-side AI may replace the text, but it must keep the same no-reveal rules.

**AI tutor (draft, item 13).** If the backend uses a generative model (Gemini) for T1/T2:
- Only the server calls the model. Its key never reaches the browser.
- `HintDTO` and `TutorAnswerDTO` get `source: "ai" | "rules"`. The frontend labels AI text as AI-generated. `simulated` stays `true` only for the rule-based tutor of the tests' in-memory server.
- Before returning AI text, the server checks it against the same no-reveal rules: no corrected code, reference solution or expected output. If the check fails, or the model errors or times out, the server answers with the rule-based text and `source: "rules"`, so the student always gets an answer.
- The allowed levels and the Hard restrictions are unchanged.
- **Filter (FR-AI-05, FR-AI-06; `AiTutorService.rejection`).** AI text is refused, and the rule-based text shown, if it is shorter than 12 or longer than 650 characters; contains a link or e-mail address; an answer or bypass phrase ("the answer is", "expected output", "corrected code", "correct answer", "the solution is", "here is the code", "output should be", "replace … with", "change … to", "ignore the previous instructions", "system prompt"); code characters (control characters, `< > = { } ; # \ "`, a backtick, or a name directly followed by `(`); an operator (`-> ++ -- && || * & | ^ % ~ [ ] +`, `!` before a name, a spaced `-` or `/`); an identifier (snake_case, camelCase, a quoted name, or a one- or two-letter name after "variable", "pointer", "parameter" and similar); or a digit. **Allowed since Phase 4** (they were refused before and made the filter refuse conceptual explanations): an operator named as such ("the `*` operator", "the `&` symbol"); an empty library call naming a function conceptually (`free()`, `printf()`, `malloc()`, `sizeof()`), never with arguments; "line N", "step N", "level N", "SO N.N", "index 0"/"element 0"; and an identifier or number that already appears in the curated guidance sent to the AI service (the activity's own vocabulary, which contains no student code or values, FR-AI-02). A Level 3 hint must end with a question. These are lexical heuristics: they can still refuse acceptable prose and can miss a disclosure phrased in plain words; passing them does not prove that a response reveals nothing. The visualizer's narration is not AI text and never goes through this filter.
- **Records (FR-AI-11, D28).** Every T1/T2 request that reaches the AI step is recorded as **metadata only**: student id, `assist` event id, kind, fixed question, activity, difficulty, hint level, AI service called, model, outcome, rejection reason, fallback, release, time. No question, guidance or response text is kept (data dictionary, `app.ai_interactions`; written to the backend log until that table exists).
- **Formal mode (FR-FAM-08).** T1 and T2 answer `403 FORMAL_ASSESSMENT_ACTIVE` during an in-progress formal session, before the grading service or the AI service is reached.
- **Hard activities (owner's decision, 3 December 2026).** The AI service is never called on a Hard activity. Hard Task 1 keeps one predefined (rule-based) Level 1 hint (`source: "rules"`, recorded as `not_called` / `hard_activity`); higher levels answer `403`; Hard Tasks 2 and 3 (verification) and tutor questions on Hard answer `403`. The grading service prepares no AI context for Hard activities.
- Too many requests: `429 RATE_LIMITED` with `Retry-After`. The frontend shows when the tutor can be asked again. The AI limit counts only requests for which the grading service prepared AI context. **The predefined Hard Task 1 Level 1 hint does not count, and is never refused by it** (Phase 6, B6-09). Formal-mode, verification and Hard refusals (`403`) are answered before the AI limit is checked; a refused or rate-limited request appends no `assist` event.
- The frontend gives up after 20 seconds (it cancels the request) and says the tutor did not answer. The server may already have recorded the hint by then; that is acceptable, because assistance is computed from the server's own events (§4), so the next attempt counts as guided either way.

### Backend-powered features: capabilities, AI tutor, voice-over, visualization

The browser never calls an AI, speech or code-runner service. It calls only these CForge endpoints, and the backend calls the outside services with its own keys. Every endpoint below needs a session (`Authorization: Bearer …`) and follows the error rules in section 1.

| # | Method & path | Request | Success | Errors | Frontend timeout |
|---|---|---|---|---|---|
| X1 | `GET /capabilities` | — | `200 CapabilitiesDTO` | 401, 403 `EMAIL_NOT_VERIFIED` | none (asked once after sign-in) |
| T2 | `POST /tutor/ask` | `TutorAskRequest` (unchanged, see Tutor) | `200 TutorAnswerDTO` with `source: "ai" \| "rules"` | 401, 403, 404, 429, 5xx | 20 s |
| X2 | `POST /voice/speak` | `SpeakRequest` | `200` audio (`audio/mpeg`, `audio/ogg` or `audio/wav`), or `200 { "url": "https://…" }` | 401, 403, 422, 429, 5xx | 15 s |
| X3 | `POST /visualize` | `VisualizeRequest` | `200 VisualizeResponse` | 401, 403, 404, 422, 429, 5xx | 15 s |

```jsonc
// X1 → 200. A feature is true only when its key is configured and the service is enabled.
{ "tutorAi": true, "voice": false, "serverVisualization": false }

// X2 request. speed: 0.5–2 (the student's voice-over rate). voice: optional voice name the server supports.
{ "text": "Line 4 in main(): x gets the value 2.", "speed": 1 }

// X3 request. code: the complete program as the student runs it (for function tasks, with the activity's public
// sample main). input: standard input, if any. Never a reference solution or a hidden test: the browser has neither.
{ "activityId": "1.1-E2", "code": "#include <stdio.h>\nint main(void) {\n  int x = 2;\n  printf(\"%d\", x);\n  return 0;\n}", "input": "" }

// X3 → 200. steps use the built-in visualizer's step format: Snapshot in src/engine/c/interpreter.ts
// (step, line, fn, narration[], frames[], globals[], heap[], out, kind, explain?). With no steps, errors are shown as
// compile errors; with steps, errors[0] is the runtime error.
{
  "steps": [
    { "step": 0, "line": 2, "fn": "main", "narration": ["main starts."], "frames": [{ "id": 1, "fn": "main", "line": 2, "vars": [] }], "globals": [], "heap": [], "out": "", "kind": "enter" }
  ],
  "errors": [],
  "output": "2"
}

// Any error, as in section 1. The message must be short and student-safe; never the upstream error or a stack trace.
{ "error": { "code": "RATE_LIMITED", "message": "Too many requests. Try again shortly." } }   // with header Retry-After: 30
```

**What the frontend does** (`src/services/features.ts`, `src/components/speech.ts`, `src/pages/Workspace.tsx`):

| Case | Tutor | Voice-over | Visualization |
|---|---|---|---|
| Flag false, X1 fails or returns 404 | T2 as today (the server's rule-based text, labelled "Rule-based") | the browser's own speech | the built-in interpreter |
| Timeout | "The tutor did not answer in time. Try again." | browser speech + "Voice unavailable" note | built-in interpreter + note + Retry |
| `429` + `Retry-After` | shows the wait, buttons disabled until then | no server voice until the wait ends; browser speech + note with the wait | built-in interpreter + note with the wait + Retry |
| `5xx`, network error, unreadable answer | fixed message, never the server's text | browser speech + note | built-in interpreter + note + Retry |
| `401` | signs out (shows sign-in) | same | same |
| `403 EMAIL_NOT_VERIFIED` | shows the Verify page | same | same |

The narration audio is cached per text and speed, so a step is fetched once; failures are not cached. Audio stops on step change, pause, voice off and page leave.

**Backend environment variables** (names only; values are set on the server and never committed):

| Variable | Used for | When missing |
|---|---|---|
| `CFORGE_AI_API_KEY` | the language model behind T1/T2 | `tutorAi: false`; T1/T2 answer with the rule-based text, `source: "rules"` |
| `CFORGE_TTS_API_KEY` | text-to-speech behind X2 | `voice: false`; X2 answers `404` |
| `CFORGE_RUNNER_API_KEY` | only if X3 uses an outside code runner | `serverVisualization: false`; X3 answers `404` |

**Rules for the backend:**
- A feature reports `false` in X1 when its key is missing or the service is switched off. X1 never reveals key names, values, providers or quotas.
- Rate-limit X2, X3 and T1/T2 **per student**, answering `429 RATE_LIMITED` with `Retry-After` in seconds (and keep `Retry-After` in `Access-Control-Expose-Headers`).
- Never return the key, the upstream URL or the upstream error body. Log upstream failures on the server, and answer `502`/`503` with `{ "error": { "code": "INTERNAL", "message": "…" } }`.
- Enforce sizes: X2 `text` up to 1,000 characters (`422` above); X3 `code` up to 20,000 characters and a step limit like the built-in interpreter (report a probable infinite loop as a runtime error).
- X3 runs only the code it receives, sandboxed; it never adds a reference solution or a hidden test, and its answer never contains one.
- During a formal assessment, X2 and X3 answer `403 FORMAL_ASSESSMENT_ACTIVE`, like T1/T2.
- Narration is recorded by the client as today (`assist` event, kind `narration`), so server voice needs no extra event.

---

### Admin area

Lets an admin see class-wide numbers and manage users inside CForge instead of editing Supabase. The frontend shows the Admin menu only when `StudentDTO.role` is `"admin"`; **that is a convenience, not access control.** Every `/admin/*` endpoint must check the role on the server (from the database, not from the token's claims alone, so a removed role takes effect at once) and answer `403 FORBIDDEN` otherwise. A student who opens `#/admin` gets "You don't have access to this page" and the frontend sends no `/admin/*` request.

- **First admin:** set on the server or in the database by the backend team (how the role is stored is the backend's choice), never through the UI. After that, only an admin can change a role, and the UI asks for confirmation first.
- **No direct database access from the browser.** The frontend never talks to Supabase and holds no service key; every admin action goes through these endpoints.
- **Data shown:** name, email, role, verification, disabled, created, last active, statuses, attempts and hint counts. Never a password, password hash, token, reset or verification link.

| # | Method & path | Request | Success | Errors | Screen |
|---|---|---|---|---|---|
| AD1 | `GET /admin/summary` | — | `200 AdminSummaryDTO` | 401, 403 | Admin dashboard |
| AD2 | `GET /admin/users?q=&role=&verified=&disabled=&page=&pageSize=` | query (all optional; `page` from 1, `pageSize` 1–100, default 20) | `200 AdminUserPage` | 401, 403, 422 | Users |
| AD3 | `GET /admin/users/{id}` | — | `200 AdminUserDetailDTO` | 401, 403, 404 | User detail |
| AD4 | `POST /admin/users/{id}/verification/resend` | — | `204` | 401, 403, 404, 409 `ALREADY_VERIFIED`, 429 | User detail → Resend verification email |
| AD5 | `POST /admin/users/{id}/password-reset` | — | `204` (the A9 email is sent to the user) | 401, 403, 404, 429 | User detail → Send password reset link |
| AD6 | `PUT /admin/users/{id}/disabled` | `{ "disabled": true }` | `200 AdminUserDTO` | 401, 403, 404, 409 `SELF_ACTION` / `LAST_ADMIN` | User detail → Disable account / Enable account |
| AD7 | `PUT /admin/users/{id}/role` | `{ "role": "admin" }` | `200 AdminUserDTO` | 401, 403, 404, 409 `SELF_ACTION` / `LAST_ADMIN`, 422 | User detail → Make admin / Remove admin role |
| AD8 | `DELETE /admin/users/{id}` | `{ "confirmEmail": "ana@example.com" }` | `204` | 401, 403, 404, 409 `SELF_ACTION` / `LAST_ADMIN`, 422 (email does not match) | User detail → Delete account (only when `hardDeleteAvailable`) |
| AD9 | `GET /admin/audit?targetId=&page=&pageSize=` | query (all optional) | `200 AuditPage`, newest first | 401, 403 | Users → Activity log tab; User detail → Activity log |

```jsonc
// AD1 → 200. statusMix: each student counted once per objective (students × 23); the six status keys are the
// CompetencyStatus values (not_assessed … needs_reinforcement), shown with their exact names.
{ "students": 42,                     // accounts with role "student"; every count below is over students only
  "activeLast7Days": 30,              // students with any event in the last 7 days
  "verified": 40, "unverified": 2,
  "attemptedThisWeek": 118,            // distinct (student, activity) pairs with a submission in the last 7 days
  "statusMix": { "not_assessed": 400, "needs_development": 120, "developing": 200, "applying": 150, "demonstrated": 80, "needs_reinforcement": 16 },
  "weakSubSkills": [ { "subSkill": "2.2.deref-write", "students": 12 } ],           // top 5: students with an unsuccessful submission diagnosed at this sub-skill
  "lowestSuccess": [ { "activityId": "2.2-M3", "submissions": 40, "passed": 9 } ], // bottom 5 by passed / submissions; identical resubmissions counted once
  "computedAt": "2026-12-06T08:00:00.000Z" }

// AdminUserDTO (a row of AD2; AD6/AD7 return it after the change)
{ "id": "uuid", "displayName": "Ana Cruz", "email": "ana@example.com", "role": "student", "emailVerified": true,
  "disabled": false, "createdAt": "…", "lastActiveAt": "…",           // null when the user has no events
  "statusSummary": { "not_assessed": 10, "needs_development": 2, "developing": 5, "applying": 4, "demonstrated": 2, "needs_reinforcement": 0 } }
// AD2 → 200
{ "items": [ /* AdminUserDTO */ ], "total": 42, "page": 1, "pageSize": 20 }

// AD3 → 200: AdminUserDTO plus
{ "objectives": [ { "objective": "1.1", "status": "applying" } ],      // all 23, in sequence order
  "recentAttempts": [ { "activityId": "2.2-E1", "ts": "…", "passed": true, "independent": false, "hintsUsed": 1 } ], // newest first, at most 20; hintsUsed = highest hint level used
  "hintsUsed": 7,                                                        // hint requests in total
  "admins": 2,                                                           // enabled admins, for the "last admin" rule
  "hardDeleteAvailable": false }                                         // true only if the server supports AD8

// AuditEntryDTO (AD9 items). before/after hold only the changed field. Never a password, token or link.
{ "id": "uuid", "ts": "…", "actor": { "id": "uuid", "displayName": "Ada Admin" },
  "action": "role_changed",   // role_changed | account_disabled | account_enabled | verification_resent | password_reset_sent | account_deleted
  "target": { "type": "user", "id": "uuid", "label": "Ana Cruz" },
  "before": { "role": "student" }, "after": { "role": "admin" } }
```

**Rules the server must enforce** (the UI disables these buttons with a short reason, but only the server can be trusted):
- An admin cannot disable or delete their own account, or remove their own admin role: `409 SELF_ACTION`.
- CForge always keeps at least one enabled admin: a change that would remove or disable the last one is `409 LAST_ADMIN`. Check this inside the same transaction as the change, so two admins acting at once cannot both succeed.
- Every successful AD4–AD8 writes one audit entry (who, what, target, when, old and new value) in the same transaction. A refused request writes none. The log never holds a password, hash, token or link, and admins cannot edit or delete it.
- Rate-limit AD4 and AD5 like A5 and A9 (`429` with `Retry-After`).
- AD8 is optional. Until it exists, AD3 returns `"hardDeleteAvailable": false` and the UI shows no delete button. When it exists, it must check `confirmEmail` against the stored email (case-insensitive).

**Suggested defaults (Alvarado's decision):**
- **Disabled account:** the server ends all of that account's sessions. Its next request, and any sign-in (A2), returns `403 ACCOUNT_DISABLED` with the message "This account has been disabled. Contact your instructor." The app then signs the user out and shows that message on the sign-in page (already built). Enabling the account lets the user sign in again; their progress is unchanged.
- **Statuses:** the server computes and stores each student's objective statuses (for example after every graded submission, item answer or progress event), so AD1, AD2 and AD3 never depend on numbers worked out in a student's browser. Today the statuses are computed in the browser from the event log (section 6); a server-side copy has to follow the same rules.

**Content editing (not built yet; waiting on a decision).** The admin "Content" page (browse Module → Objective → Activities, edit the student-facing text, an "Answer key" section for reference solutions and hidden tests, Draft / Published / Hidden, "Needs instructor review", last edited by and when) is held until the team decides **where edited content lives**. Today the activities are TypeScript files in `FRONTEND/src/content`, and the grading service has its own copy; the catalog (C1) and grading both read those files. What the page would need from the server, once that is decided:
- Admin-only endpoints to list activities with their state (`draft`, `published`, `hidden`), review flag and last editor; to read one activity's student-facing text; to read and save its answer key separately (only ever fetched by the admin page, never by C1/C2); to save a draft; to publish; and to hide or unhide (no hard delete).
- On publish, the server runs the same checks as `npm run validate:content`: the basic-C rule (no ternary, bitwise, switch, malloc, struct and so on outside the objectives that teach them), the banned-words check ("demo", "mock", "fake", "simulated", emojis), and the reference solution passing its own tests. Errors come back as `422 VALIDATION` with `details.fields`: `{ "fields": { "task": "Uses the word \"demo\".", "ref": "Line 4 uses a ternary (?:)." } }`, so the page can show each next to its field.
- The grading service grades against the published version, and C1 serves only published, not hidden, activities.
- Every content change goes into the same audit log (`target.type: "activity"`).

---

### Formal assessment (SRS FR-FAM; D2)

Sessions are authorized by the researchers outside CForge (`app.authorize_formal_session`, `supabase/formal_assessment.sql`); there is no researcher UI. Records go to `app.formal_assessment_records`, never to the event log, so they cannot influence the adaptive engine, and P5 does not touch them. Without the migration, F1 answers `{ "provisioned": false, "session": null }` and the mode is off.

| # | Method & path | Request | Success | Errors |
|---|---|---|---|---|
| F1 | `GET /formal/session` | — | `200 FormalSessionResponse` (the latest authorized or in-progress session; `status` is `authorized`, `not_yet_open`, `in_progress` or `expired`) | 401 |
| F2 | `POST /formal/session/start` | — | `200 FormalSessionResponse` | 404 `NO_FORMAL_SESSION`, 409 `FORMAL_SESSION_*`, 409 `FORM_NOT_VALIDATED` |
| F3 | `GET /formal/tasks` | — | `200 FormalTasksDTO` (no hints, reference solutions or hidden test code) | 404, 409 |
| F4 | `POST /formal/submissions` | `{ taskId, submission, clientRequestId? }` | `200 FormalSubmitResult`: compiler and runtime messages only (tests only if the validated form allows them); a repeated `clientRequestId` is recorded once | 404, 409, 422 |
| F5 | `POST /formal/session/finish` | — | `200` | 404, 409 |

- A form is usable only when `validated` with an approval record; the technical fixture forms run only where the grading service has `CFORGE_ALLOW_FIXTURE_FORMS=true` (test environments).
- Each refusal of a learning request during a session is logged (`FORMAL_GUARD`) for the audit.

## 3. Visibility rules for `EvaluationDTO` (no answers revealed)

| Field / case | What the server may return |
|---|---|
| Sample test (`isSample: true`, visible) | `actualOutput`, `expectedOutput`, `error` |
| Other visible tests, failed | `actualOutput`, `error`, `firstMismatch: { line, expected, actual }` (that one line only), **no `expectedOutput`** |
| Hidden tests | `passed`, `skills` only, with no output, no error text and no mismatch |
| Trace (`kind: trace`) | `trace.lines[{ index, status: correct\|wrong\|extra }]`, `missingLines`, `accuracy`, with **no expected output anywhere** (`tests[0]` is a hidden placeholder) |
| Build / memory | `build.correct` + `firstWrongIndex`, or `cells[{ name, correct }]`, never the correct values |
| `diagnosis` | `status` = `identified` \| `unidentified` \| `none`. `subSkill` is set only when the evidence names one; otherwise `status: "unidentified"` and the reason says CForge could not identify a specific sub-skill. |
| `timedOut: true` | set when any test run exceeded the execution step limit (200,000 steps, FR-EXE-09); the result is unsuccessful and copied into the `attempt` event. Other limits (D9): a 256 KiB simulated heap (allocation beyond it returns `NULL`), 10,000 characters of output (`E_OUTPUT_LIMIT`), 1,200 recorded visualizer steps (`truncated`). Unsupported constructs (FR-EXE-03) give one `E_UNSUPPORTED` diagnostic that names the construct. |
| Never | the reference solution, hidden test code, concept-check regexes, item answers |

Example: Scenario C, the 2.2-E1 activity with the submission `int old = update(score);`:

```jsonc
{ "evaluation": {
    "id": "uuid", "activityId": "2.2-E1", "objective": "2.2", "kind": "fix", "context": "practice", "submissionNo": 1,
    "passed": false, "compiled": false,
    "diagnostics": [{ "severity": "error", "code": "E_ARG_NOT_ADDRESS", "line": 13, "location": "student",
                      "message": "passing argument 1 of 'update' makes pointer from integer: int * expected, but int given — …" }],
    "tests": [], "checks": [], "bySubSkill": [],
    "diagnosis": { "status": "identified", "subSkill": "3.1.address-of", "objective": "3.1", "signal": "compiler",
                   "errorPattern": "M_ADDR_MISSING", "evidence": { "line": 13, "detail": "E_ARG_NOT_ADDRESS" }, "candidates": [],
                   "reason": "Line 13 did not compile: “passing argument 1 of 'update' makes pointer from integer…”. This points to the sub-skill “gets an address with &” (SO 3.1 …)" },
    "createdAt": "…" },
  "event": { "id": "uuid", "type": "attempt", "ts": "…", "schemaVersion": 1, "studentId": "uuid", "payload": { /* AttemptPayload */ } } }
```

`checks` lists the activity's rubric criteria with their results (`CheckResultDTO`: `id`, `description`, `passed`,
`skills`, `level`, `basis`). `level` is `mandatory` (decides completion together with the tests) or `supplementary`
(counted in CAR only); `basis` is how the criterion is decided: `structural` (analysis of the parsed program, names
free), `response` (one element of a trace, memory or build response), `runtime` (the interpreter's leak check) or
`pattern` (a source pattern on given names). The attempt event records `checksPassed`/`checksTotal` over all of them:
the CAR evidence of that submission (RECOMPUTATION.md, D10). Since content 2026.12.3 (final Phase 5 corrections) all 207
released activities have criteria (2026.12.2: 206 of 207); earlier attempts keep the counts recorded with them.

---

## 4. Assistance (how "independent" is decided)

The server computes `AttemptPayload.assistance` from the student's events for that activity (`src/services/assistance.ts`):

| Field | Meaning |
|---|---|
| `hintMax` | the highest hint level in `assist` events since the previous `attempt` on this activity |
| `visualizerBeforePass` | an `assist` event with `kind: "visualizer"` since the previous attempt, **on predict activities only** (`trace`, `memory`), where the visualizer shows the answer. On `code`, `fix` and `build` activities it stays `false`: the visualizer is allowed there (proposal Table 15) |
| `help` | the distinct kinds among `tutor`, `narration` and `reference` in `assist` events since the previous attempt; leave the field out when there are none |
| `revealed` | an `assist` event with `kind: "reveal"` at any time, **or**, for trace activities, two or more earlier failed attempts (the visualizer unlocks after two wrong tries) |

The adaptive engine then treats an attempt as **independent** only if all of these hold:
- it passed;
- `hintMax` is 0;
- `visualizerBeforePass` is false;
- `revealed` is false;
- `help` is empty.

This follows the proposal (Evaluation B): an independent attempt uses no hints, AI explanations, narration or concept references. The `assist` kinds:

| `kind` | Written by | When |
|---|---|---|
| `hint` | the server, on T1 | a hint was shown |
| `tutor` | the server, on T2 | a tutor question was answered (T2 returns the event as `event`) |
| `narration` | the client, via P2 | voice-over or "read aloud" played on the activity (once per try) |
| `reference` | the client, via P2 | a concept reference was opened from the activity (once per try) |
| `visualizer` | the client, via P2 | the visualizer was opened before a correct prediction |
| `reveal` | the client or the server | the answer was shown |

Passing with hints is always **guided**.

---

## 5. Diagnosis signal order (implemented by `engine/grading/diagnose.ts`)

1. Compiler and runtime diagnostics in the student's lines → error pattern → sub-skill (for example `E_ARG_NOT_ADDRESS` → `3.1.address-of`, `W_UNUSED_RETURN` → `1.4.store-return`).
2. Failed tests → their sub-skill tags. A sub-skill is named only when the evidence singles one out.
3. Failed concept checks → their sub-skill tags.
4. Execution-trace divergence against the reference on the same test.
5. Signature mismatch: diagnostics located in the test harness's `main()` (`location: "harness"`).

If nothing matches: `status: "unidentified"`. Never invent a diagnosis.

---

## 6. Adaptive engine (where the rules run)

The frontend computes everything adaptive from the event log with the pure module `src/adaptive`:
- competency statuses;
- unlocking;
- difficulty changes;
- remediation stages;
- recommendations;
- plain-language decisions.

The call is `buildModel(events, indexContent(catalog), THRESHOLDS)`.

**Thresholds are fixed, the same for every student, and never come from the student.** Wherever the server runs these rules (the lock check on E1 in particular), it must use exactly these values, which are `THRESHOLDS` in `types.ts`:

| Threshold | Value | Meaning |
|---|---|---|
| `indepForApplying` | 2 | independent passes on different Medium/Hard activities for Applying Independently |
| `hardForDemonstrated` | 2 | **compatibility only**, no longer used by the engine; keep accepting it in P7 until the server drops its check |
| `verificationActivities` | 2 | unseen **reserved** Hard activities completed independently for Independent Competency Verification |
| `verificationMaxSubmissions` | 3 | evaluated submissions allowed on each verification activity (identical resubmissions counted once) |
| `verificationCar` | 70 | minimum CAR (%) over the verification activities |
| `reinforceRoundPasses` | 1 | a reinforcement round's practice ends after this many passed activities (help allowed) … |
| `reinforceRoundMax` | 3 | … or this many attempted activities; then one unseen check without help |
| `remediationCycles` | 2 | R12: failed checks (cycles) before the instructor is flagged and the challenge is restored |
| `failsToStepDown` | 2 | R5 (b): consecutive **activities** at the current level not completed (unsuccessful or abandoned) before the recommended difficulty goes down (at Easy: the laboratory is recommended) |
| `successesToStepUp` | 2 | R3: consecutive independent successes on **distinct activities** at the current level before it goes up |
| `reinforceSuccesses` | 2 | independent successes that mark a sub-skill developed. (Until `thresholds-2026.12-provisional-2` it also ended a *regression* reinforcement; that now needs one unseen independent success, FR-CPR-05.) |
| `integrationSuccesses` | 1 | independent successes in integration practice before the original challenge reopens |
| `quickCheckItems` | 2 | items in a remediation quick check |

Two further counts are fixed by the SRS text and are part of the engine (`ENGINE_VERSION`), not of `THRESHOLDS`:
R5 (a) three unsuccessful submissions on one activity without improvement in satisfied criteria; Table A-2 three
consecutive unsuccessful Easy activities for Needs Development.

Using a student's stored settings here would let a student loosen their own locks. The values are provisional (subject to research and instructor validation); when they change, both sides change together.

The backend **does not need** to compute any of this for v1. Server-side reporting (for example an instructor view) would need the same rules; how to provide them is the backend team's choice, as in §0. Changing a threshold recomputes a student's history under the new rule, which is intended while the thresholds are provisional.

**Evidence records (item 11)** are computed by the engine from the same log, so the backend stores nothing extra for them:
- misconception records per student × objective × signature (an error pattern, or `subskill:<id>` when none applies), with the states suspected, probable, supported and resolved. **The transitions are the team's proposal, not the proposal document's, and are pending team confirmation** (`MISCONCEPTION_RULES` in `src/adaptive/fold.ts`): suspected on a first sign or a wrong skill-check answer; probable when the signature recurs in a new submission within the objective; supported when the remediation quick check for it is failed; resolved after its reinforcement, by an independent success on an activity of that objective first opened after the reinforcement, with no recurrence since. Records never change a competency status;
- abandonment: an activity attempted, not completed, whose last `activity_opened` / `activity_left` event is a leave after its last submission;
- first time each activity was seen (opened or attempted), used for "unseen" activities.

**Independent Competency Verification (item 4b; proposal Table 17, Evaluation D, R8).** Demonstrated Competency is reached only by passing verification, decided from facts in the log (never from the `context` a client sends):
- verification is **offered** when the objective reaches Applying Independently, or at once when the skill check is strong for it (the fast track, which can go straight to Demonstrated);
- it is **passed** by `verificationActivities` of the objective's **reserved** verification activities (FR-IV-02; two Hard per objective, Hard Tasks 2 and 3 of the release) that were **unseen** when it was offered (first opened or attempted after that moment), each completed **independently** (§4) within its first `verificationMaxSubmissions` evaluated submissions, with CAR over them of at least `verificationCar` (with today's content every criterion is mandatory, so a pass already meets it). Ordinary Medium and Hard practice never counts;
- **not passed (FR-IV-06):** when the reserved activities still usable (unseen at the offer, not passed, fewer than `verificationMaxSubmissions` tries) can no longer complete it, the offer closes (`verification.notPassedAt`); it is offered again after renewed independent evidence (an independent success on a Medium or Hard practice activity);
- **deferred (FR-IV-08):** when fewer than `verificationActivities` reserved activities are still unseen at the moment of an offer, verification is deferred and the decision is logged (`verification.deferredAt`); it is never waived. With two reserved activities per objective, any failed verification try leads to a deferral (decision D4-E);
- **withdrawn:** Applying Independently → Developing (two consecutive independent failures on practice, Table A-2) closes an open offer;
- E1 refuses a reserved activity outside verification (`ACTIVITY_LOCKED`); the server assigns `context: "verification"` to tries that can still count and help is off for them (Table 15).
- In API mode "unseen" relies on `activity_opened` (P2). A server that does not accept it yet makes "unseen" mean "not attempted before".

**Rules R4, R14 and R12 (item 6; proposal Table 12)**, computed by the engine from the log:
- **R4, reduce instructional assistance:** a guided success that used a level 2 or 3 hint keeps the recommended difficulty and lowers the next activity's maximum hint level by one (Easy 3 → 2, Medium 2 → 1), until the next activity of that objective is completed. (Reading chosen: one below the activity's usual maximum. The other reading, one below the level used, differs only for Easy after a level 2 hint.)
- **R14, excessive hint dependency:** when three of the last four successes in an objective are guided, the Concept Playground experiment for that objective is recommended (until it is run or the next submission there) and the next activity allows Level 1 hints only. Integrated objectives have no playground, so only the cap applies.
- **Reinforcement cycle and R12 (proposal Part E, steps 7–8):** a cycle is a short **round** of 1–3 reinforcement activities (it ends after `reinforceRoundPasses` passed, help allowed, or `reinforceRoundMax` attempted) followed by **one check** on an activity of the reinforcement path the student has **not seen** before the check became due, with **no help** (no hints, tutor, narration or references; T1 and T2 refuse). Passing the check verifies the reinforcement and reopens the interrupted challenge (R11). A failed check ends the cycle and a new round starts. After `remediationCycles` failed cycles (**R12**) the decision log flags the instructor (`instructor_consultation`), the reinforcement cycle ends and the challenge reopens; if it then fails again on the same sub-skill, the remediation is released (stage `released`) instead of starting another cycle.
- **Needs Reinforcement ends (FR-CPR-05, FR-RM-11)** only when the unseen check was passed **and** the resumed challenge is solved without help. Otherwise (resumed with guidance, cycle limit, released, or superseded by another sub-skill) the reinforced objective stays at Needs Reinforcement until the student passes, without help, one of its activities first seen after that moment. Its genuine dependents stay locked meanwhile (R9). The round sizes and the cycle count are configurable and **pending team confirmation**. Only seen practice activities stay open during a check; they do not count toward it.

**Integrated challenges (item 8; proposal Table 18, R10)**, computed by the engine:
- **R10:** a challenge opens when every objective in its `requires` is at Applying Independently or better (the heap variants of IC-2 also need SO 3.3). The lock check on E1 (`activityAccess`) refuses a locked challenge with `ACTIVITY_LOCKED`, like any activity.
- A challenge never changes an objective's status, difficulty, regression or verification, and it is not part of the 207 (totals, SCR and CAR leave it out). It counts as **completed** when passed independently; challenges are treated as Hard practice (a Level 1 hint, which makes the try guided).
- A failure is attributed with the same signature and quick-check procedure as cross-module remediation: every competency the challenge combines counts as a prerequisite, so only the weak one is revisited: the reinforcement uses the activities of the objective the quick check confirmed (Part E, step 6). The objective a challenge is listed under (its anchor, e.g. SO 2.7 for IC-4) is for display only; misconception records from a challenge go to the diagnosed sub-skill's objective. If the quick check is passed (a slip), the student gets integration feedback and another challenge of the same category is recommended.
- Challenges are offered on the Integrated page as soon as they open, and recommended once every unlocked objective is demonstrated. Transfer distances (near or far) are labels pending instructor review.

**Primary indicators (item 7)** are computed from the same log by `primaryIndicators` in `src/adaptive/queries.ts`, exactly as the proposal's Table 22 defines them (SCR per module, independent and guided; CAR per objective; HLCR; ARC; RTA), with the provisional benchmarks of Table 23. Server-side reporting (an instructor or researcher view) should reuse that function rather than re-derive the formulas. RTA counts, as the near-transfer task, the interrupted challenge resumed after reinforcement, because CForge has no variant families yet.

Remediation ids are deterministic (`rem-<id of the attempt event that triggered it>`), so `remediationId` in requests always refers to something the server can find in the event log.

---

## 7. What the server must store (suggestion, not a schema)

| Data | Notes |
|---|---|
| students | id, displayName, email (unique, lower-case), password hash, createdAt |
| settings | one JSON document per student (`SettingsDTO`) |
| progress events | id, studentId, ts, schemaVersion, type, payload (JSON). Append-only, except `DELETE /progress`. |
| drafts | studentId + activityId → code, updatedAt |
| evaluations | id, studentId, `EvaluationDTO` JSON (needed by tutor hints; the last about 60 per student is enough) |
| content | for example loaded from `export/content.server.json` (reference solutions and answers, never exposed to browsers) |

Row-level security: a student only ever reads and writes their own rows.

---

## 8. Coming next (outline; completed from the proposal before each item is built)

These shapes are placeholders so the backend team can see what is coming. Each is completed from the proposal (`FRONTEND/docs/PROPOSAL_EXCERPTS.md`) before the item is built.

| Item | What changes in the API |
|---|---|
| 11 Evidence records | **Specified** above (P1, P2, P5, E1 step 5, §6) |
| 4b Verification rule | **Specified** in §6. No refusal: an activity with too many submissions simply stops counting toward verification |
| 8 Integrated challenges | **Specified** in §2 (catalogue) and §6 |
| 1 Formal assessment | New endpoints to read the test status, start a test (form A or B assigned by the server), save responses and submit; the tutor refuses requests during an open test; researchers open the post-test |
