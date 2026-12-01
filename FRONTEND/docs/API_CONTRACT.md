# CForge API Contract (v1)

> **Draft — to be agreed with the backend team.** Nothing here is final until the backend team accepts it. The frontend talks only to the server described here; the frontend's tests run against a test-only reference server that implements this draft (`FRONTEND/tests/support/reference-server`).

> **Draft changes for the team leader's items (2026-11-30)**, to agree before the backend builds them:
> - **Item 4a (done in the frontend):** thresholds are fixed and never come from the student. P7 carries none; §6 lists the values the server's lock check must use.
> - **Item 3:** password reset, change password and edit name: new endpoints A9–A12 (“Password and profile”), new error code `WRONG_PASSWORD`.
> - **Item 12:** idempotent evaluation (`clientRequestId`, `clientSubmittedAt` on E1) and newest-wins drafts (`updatedAt` on P4).
> - **Item 13:** AI tutor: `source` on tutor answers and hints, 429 on T1/T2.
> - **Independent (after item 7):** new `assist` kinds `tutor` (written by T2, returned as `event`), `narration` and `reference` (posted by the client); `AttemptPayload.assistance.help`; the visualizer counts only on predict activities (§4).
> - **Item 11:** evidence records: response time (`activeMs` on E1), identical resubmissions (`submissionHash`, `duplicateOf`), opening and leaving an activity (P2), and a reset record that P5 keeps.
> - **Item 4b:** the verification rule (§6) changes how Demonstrated Competency is reached; new fixed thresholds `verificationActivities`, `verificationMaxSubmissions`, `verificationCar`; `hardForDemonstrated` stays only for compatibility. No new endpoint and no refusal.
> - **Item 6:** rules R4, R14 and R12 (§6); T1 refuses levels above the engine's `hintCap`; T2 refuses during verification; new fixed thresholds `reinforceRoundPasses`, `reinforceRoundMax`, `remediationCycles`; Hard practice allows a Level 1 hint (Table 15).
> - **Frontend now server-only (2026-12-01):** the frontend no longer has an in-browser mode; every student goes through the server and email verification. `StudentDTO` and `RegisterRequest` no longer carry `demo` (a server that still sends `demo: null` does no harm; the column can go). A missing `source` on a hint or tutor answer is labelled “Rule-based”.
> - **Item 8:** the catalog gains `challenges` and `challengeCategories` (integrated challenges IC-1 to IC-5, Table 18); C2 and E1 accept their ids (`IC-1a` … `IC-5c`); the lock check covers them (R10).
> - **Item 1:** outlined in §8; its details follow the proposal and are added before it is built.

For the backend team (Spring Boot + Supabase PostgreSQL). The frontend needs your server; its address is one line in `FRONTEND/.env` (see the frontend README, "Run with the backend"):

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

**Where grading runs is the backend team's decision.** The options, in no particular order:

| Option | What it means | Trade-off |
|---|---|---|
| **(a) Keep grading in the browser** | The client grades with the modules above and sends the result. The backend stores events and serves content. | No server grading work. Reference solutions and hidden tests stay in the downloaded app, and results can be altered by a modified client. **The frontend as built does not do this:** it leaves the grading modules out of the app and calls E1. |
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
| Content type | JSON in and out (`application/json`). Dates are ISO-8601 strings in UTC. |
| IDs | Student, event and evaluation ids are UUID strings. Content ids are fixed strings (`2.2-E1`, `1.4.store-return`, `d3.1a`). |
| Errors | Every non-2xx response has the body `ApiErrorBody`: `{ "error": { "code": "VALIDATION", "message": "Readable text shown to the student", "details": {} } }` |
| On 401 | The client drops the token and shows the sign-in screen. |
| On 403 `EMAIL_NOT_VERIFIED` | The client shows the Verify page and loads nothing else. |
| CORS | Allow the frontend origin, the `Authorization` header and methods GET/POST/PUT/PATCH/DELETE (PATCH is new, for A11). Expose `Retry-After` (`Access-Control-Expose-Headers: Retry-After`) so the browser can read it on 429; the client falls back to `error.details.retryAfterSec`, then 60. |

**Error codes** (`ApiErrorCode`):

| HTTP | code | When |
|---|---|---|
| 400 | `BAD_REQUEST` | malformed JSON |
| 401 | `UNAUTHORIZED` | missing/expired token, wrong password |
| 403 | `FORBIDDEN` | e.g. a hint level not allowed at this difficulty, or grading an activity that is locked for the student (E1) |
| 404 | `NOT_FOUND` | unknown activity/item id |
| 403 | `EMAIL_NOT_VERIFIED` | any protected request from an account whose email is not verified (see “Email verification”) |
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
| A6 | `POST /auth/verify-email` | `{ "token": "…" }` (no auth needed) | `200 { "status": "verified", "session": SessionDTO }` (signs the student in; see “Signing in from the link”) | 400 invalid, 409 already verified, 410 expired | `#/verify-email?token=…` |
| A7 | `GET /auth/verification-status` | — | `200 { "verified": boolean }` | 401, 429 (with `Retry-After`; the page waits that long) | Verify page: asked every 5 s while the tab is visible, and by “Already verified? Check now” |
| A8 | `PUT /auth/pending-email` | `{ "email": "…" }` | `204` (email replaced, a new link is sent) | 401, 409 `EMAIL_IN_USE` / `ALREADY_VERIFIED`, 422, 429 (the email is **not** changed) | Verify page → Use a different email |
| A9 | `POST /auth/password/forgot` | `{ "email": "…" }` (no auth needed) | `204`, **whether or not an account has this email** | 422, 429 | Sign in → Forgot password? |
| A10 | `POST /auth/password/reset` | `{ "token": "…", "newPassword": "…" }` (no auth needed) | `204` | 400 invalid or used, 410 expired, 422 | `#/reset-password?token=…` |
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
// A6 responses: 200 { "status": "verified", "session": { /* SessionDTO, student.emailVerified: true */ } } · 409 already verified · 410 expired · 400 invalid or unknown token
// A5/A8 when rate limited: 429 with header Retry-After: <seconds> and code RATE_LIMITED
```

`emailVerified` is **always** present in `StudentDTO` (A2, A4 and inside A1). The frontend treats a missing value as **not verified**.

Validation: `displayName` is non-empty, `email` is valid and stored lower-case, and `password` has at least 8 characters.

### Email verification

> Draft — to be agreed with the backend team, like the rest of this document.

**Flow.** Register (A1) → the student is signed in but unverified and sees only the Verify page → the student opens the emailed link → the frontend route `/#/verify-email?token=…` calls A6 → the student is signed in and lands on the Dashboard with a short “Email verified” message. Until then the frontend loads no progress, content or settings. Other tabs of the same browser still on the Verify page move on at once; a Verify page on another device notices through A7 within about 5 seconds.

**Signing in from the link (A6 `session`).** On a valid token, A6 returns a `SessionDTO` for that student, so the link works on any device, including one that was never signed in. Backend requirements:

- issue the session **only** for a valid token: unknown, replaced, expired (24 h) or already used tokens get 400 / 410 / 409 and **no** session;
- the token is **single-use**: mark it used in the same transaction that sets the student verified and issues the session, so a second request answers 409;
- the session is an ordinary session (same lifetime and revocation as A2).

If A6 returns no `session`, the frontend still works: a browser that is already signed in continues with its own session, and any other browser shows the sign-in page with “Email verified. Please sign in.”

**The frontend guard is UX only, not security.** The backend must refuse every protected request from an unverified account (content, progress, settings, evaluation, tutor: C*, P*, E*, T*) with `403` and code `EMAIL_NOT_VERIFIED`. Only A1–A8 work while unverified. When the client gets this 403 it shows the Verify page.

**Rules the frontend expects** (the frontend's tests use these values; the backend may choose its own and report them through `Retry-After`):

| Rule | Value the tests use |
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

**Reset (A10).** On a valid token: set the new password (at least 8 characters, else `422 VALIDATION`), mark the token used in the same transaction, and end every existing session of that student (they get `401` on their next request). A10 does **not** sign the student in: the frontend shows the sign-in page with “Password changed. Sign in with your new password.”

**Edit name (A11).** `displayName` is trimmed and must have 1 to 60 characters, else `422 VALIDATION`. Returns the updated `StudentDTO`.

**Change password (A12).** Needs the current password: a wrong one answers `422 WRONG_PASSWORD`, never `401`, because `401` signs the student out on the client. The new password needs at least 8 characters. Whether other sessions end is the backend team's choice; the current session stays valid.

A11 and A12 are protected like every other endpoint (`401` without a session, `403 EMAIL_NOT_VERIFIED` while unverified). A9 and A10 need no session.

### Content (public: never contains reference solutions, hidden test code, item answers or check patterns)

| # | Method & path | Success | Errors | Screen |
|---|---|---|---|---|
| C1 | `GET /content/catalog` | `200 CatalogDTO` | 401 | App start; used by every page (dashboard, path, modules, objectives, integrated, analytics, diagnostic, quick check) |
| C2 | `GET /content/activities/{id}` | `200 ActivityDTO` | 401, 404 | Workspace |

`CatalogDTO` contains:
- `modules`, `objectives` (with `prereqs`) and `sequence`;
- `subSkills` (with `reinforcementActivityIds` and `quickCheckItemIds`);
- `errorPatterns`;
- `activities` as `ActivitySummaryDTO[]`, which carry the sub-skill tags per test and check;
- `items` (diagnostic and quick-check items, presentation only);
- `challenges` (item 8): the 15 cross-module integrated challenges `IC-1a` … `IC-5c` as `ActivitySummaryDTO`s with a `challenge` field `{ category, transfer: "near" | "far", requires, recommended }`, kept **apart from `activities`** (the 345 are unchanged), and `challengeCategories` (Table 18: id, title, required objectives, `heapRequires`, `recommended`, example).

`GET /content/activities/{id}` (C2) and `POST /evaluations` (E1) accept challenge ids like any activity id; `export:content` includes the challenges in `activities.public.json` and, with their answers, in `content.server.json` (`challenges`).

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

- **P2 accepts only** `assist`, `diagnostic_completed`, `diagnostic_reset`, `lab_run`, `activity_opened` and `activity_left`. It answers `422` for `attempt`, `diagnostic_response`, `quickcheck_response` and `progress_reset`, which only the server writes (as a side effect of E1/E2 and P5).
- **P2 and leaving a page (item 11):** `activity_left` is often sent while the tab closes, with `fetch(..., { keepalive: true })` and the usual `Authorization` header. Accept it like any other P2 request; the body is small.
- **P4 (draft, item 12):** `updatedAt` is when the student last typed, by the browser's clock; drafts typed offline are sent when the browser is back online. **The newer draft wins:** if the stored draft has a later `updatedAt`, keep it and return it unchanged; the client then shows the returned code. Without `updatedAt` (older clients), the request always wins.
- **P5** restores the new-student state, and keeps a record of it (item 11):
  - archive the student's events (keep them for research, never return them again), then append one server event `progress_reset` with `{ "archivedEvents": <number archived> }`;
  - earlier `progress_reset` records are not archived: P1 keeps returning them, so the reset history stays visible;
  - delete drafts and stored evaluations, as before, and **keep** settings.
  The engine folds only the events after the last `progress_reset`, so a server that cannot archive still gives the right result if it keeps the whole log.
- **P7:** `DEFAULT_SETTINGS` in `types.ts` is the default (theme, voice, sidebar). `SettingsDTO` has **no `thresholds`**: students cannot change the adaptive thresholds. For compatibility with servers that still require the field, the frontend sends `thresholds` equal to the fixed values (§6); the server must **ignore** it, never store or use it, and drop any value stored earlier.

**Event envelope** (`ProgressEventDTO`):

```jsonc
{ "id": "uuid", "studentId": "uuid", "ts": "2026-11-28T03:05:14.123Z", "schemaVersion": 1,
  "type": "attempt" | "assist" | "diagnostic_response" | "diagnostic_completed" | "diagnostic_reset" | "quickcheck_response" | "lab_run"
        | "activity_opened" | "activity_left" | "progress_reset",
  "payload": { /* ProgressEventPayloads[type] */ } }
```

**The server assigns `id` and `ts`.** Within a student, `ts` must be **strictly increasing** in the order events are written: add 1 ms if two writes land in the same millisecond. The adaptive engine replays events in `ts` order.

### Evaluation (single write path for attempts)

| # | Method & path | Request | Success | Errors | Screen |
|---|---|---|---|---|---|
| E1 | `POST /evaluations` | `EvaluationRequest` | `201 EvaluationResponse` | 401, **403**, 404, 422 | Workspace → **Check My Skill** / Check my prediction |
| E2 | `POST /evaluations/items` | `ItemEvaluationRequest` | `201 ItemEvaluationResponse` | 401, 404, 422 | Interactive skill check; remediation Quick check |

**Backend requirement: refuse grading for a locked activity (draft).** The frontend never submits a locked activity, but a modified client could. So the server must refuse.

An activity is **locked** for a student when:
- its objective's prerequisites are not yet at Applying Independently (or one below them needs reinforcement); or
- a remediation is active and the activity is not on that remediation's current path. This includes the original challenge, which stays read-only until the remediation reaches its resume stage.

The reference behaviour is `activityAccess()` in `src/adaptive/queries.ts`, applied to the student's own event log. The test reference server enforces it before grading. How the backend evaluates it is the backend team's decision (see §0). A refused request records no event. The response is:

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

Store both in the attempt payload (`AttemptPayload.clientRequestId`, `AttemptPayload.clientSubmittedAt`); the test reference server does. A queued submission keeps the `context` the engine gave it when the button was pressed.

The lock check (step 0) runs when the request arrives. If the activity is locked by then, the usual `403` applies, and the frontend drops the queued request and shows the reason.

**E1 server steps** (the test reference server does exactly this, in `tests/support/reference-server/index.ts`):
0. Refuse with `403` (above) if the activity is locked for this student.
1. Load the activity. Answer `422` if `submission.kind` doesn't match: code/fix → `code`, trace → `trace`, build → `build`, memory → `memory`.
2. `submissionNo` = the number of earlier `attempt` events for this student and activity, plus 1.
3. Grade the submission into an `EvaluationDTO`. The reference behaviour is `grade()` in `engine/grading/evaluate.ts`; see §0 for where this runs.
4. `assistance = computeAssistance(events, activityId, kind)`, as in `src/services/assistance.ts` (see §4).
5. Append an `attempt` event whose payload is `AttemptPayload`, built from the evaluation. Include `code` for code submissions; it is needed to restore a challenge after remediation. Evidence fields (item 11):
   - `responseMs`: the request's `activeMs` (the time the activity was visible since it was opened or last submitted, measured by the browser), rounded and capped at 24 hours; leave it out if the request has none;
   - `submissionHash`: `submissionHash(submission)` from `src/services/submissions.ts` (line endings and trailing spaces do not count; any other change does);
   - `duplicateOf`: if an earlier attempt of this student on this activity has the same `submissionHash`, the id of the first such event. **Identical resubmissions are counted once** (proposal, Evaluation B): the attempt is still graded, recorded and returned, but the engine takes no new evidence from it.
6. Store the evaluation, so tutor hints can refer to it by `evaluationId`.
7. Return `{ evaluation, event }`.

`context` and `remediationId` come from the client's adaptive engine. Store them as given.

**E2 server steps:**
- Grade the response. The reference behaviour is `gradeItem(item, response)` in `engine/grading/items.ts`.
- If `remediationId` is present, append `quickcheck_response`. Otherwise append `diagnostic_response`.
- A `skip` response together with a `remediationId` is `422`: the quick check cannot be skipped.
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

The rule-based tutor text is built by `src/services/mock/tutorRules.ts` (server-only). A future server-side AI may replace the text, but it must keep the same no-reveal rules.

**AI tutor (draft, item 13).** If the backend uses a generative model (Gemini) for T1/T2:
- Only the server calls the model. Its key never reaches the browser.
- `HintDTO` and `TutorAnswerDTO` get `source: "ai" | "rules"`. The frontend labels AI text as AI-generated. The frontend no longer reads `simulated`; a missing `source` is labelled “Rule-based”.
- Before returning AI text, the server checks it against the same no-reveal rules: no corrected code, reference solution or expected output. If the check fails, or the model errors or times out, the server answers with the rule-based text and `source: "rules"`, so the student always gets an answer.
- The allowed levels and the Hard restrictions are unchanged.
- Too many requests: `429 RATE_LIMITED` with `Retry-After`. The frontend shows when the tutor can be asked again.
- The frontend gives up after 20 seconds (it cancels the request) and says the tutor did not answer. The server may already have recorded the hint by then; that is acceptable, because assistance is computed from the server's own events (§4), so the next attempt counts as guided either way.

---

## 3. Visibility rules for `EvaluationDTO` (no answers revealed)

| Field / case | What the server may return |
|---|---|
| Sample test (`isSample: true`, visible) | `actualOutput`, `expectedOutput`, `error` |
| Other visible tests, failed | `actualOutput`, `error`, `firstMismatch: { line, expected, actual }` (that one line only), **no `expectedOutput`** |
| Hidden tests | `passed`, `skills` only, with no output, no error text and no mismatch |
| Trace (`kind: trace`) | `trace.lines[{ index, status: correct\|wrong\|extra }]`, `missingLines`, `accuracy`, with **no expected output anywhere** (`tests[0]` is a hidden placeholder) |
| Build / memory | `build.correct` + `firstWrongIndex`, or `cells[{ name, correct }]`, never the correct values |
| `diagnosis` | `status` = `identified` \| `unidentified` \| `none`. `subSkill` is set only when the evidence names one; otherwise `status: "unidentified"` and the reason says CForge could not identify a specific sub-skill. |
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
| `verificationActivities` | 2 | unseen activities completed independently for Independent Competency Verification |
| `verificationMaxSubmissions` | 3 | evaluated submissions allowed on each verification activity (identical resubmissions counted once) |
| `verificationCar` | 70 | minimum CAR (%) over the verification activities |
| `reinforceRoundPasses` | 1 | a reinforcement round's practice ends after this many passed activities (help allowed) … |
| `reinforceRoundMax` | 3 | … or this many attempted activities; then one unseen check without help |
| `remediationCycles` | 2 | R12: failed checks (cycles) before the instructor is flagged and the challenge is restored |
| `failsToStepDown` | 2 | consecutive failures before the recommended difficulty goes down |
| `successesToStepUp` | 2 | consecutive independent successes before it goes up |
| `reinforceSuccesses` | 2 | independent successes that end a *regression* reinforcement, and that mark a sub-skill developed (remediation uses the cycle above) |
| `integrationSuccesses` | 1 | independent successes in integration practice before the original challenge reopens |
| `quickCheckItems` | 2 | items in a remediation quick check |

Using a student's stored settings here would let a student loosen their own locks. The values are provisional (subject to research and instructor validation); when they change, both sides change together.

The backend **does not need** to compute any of this for v1. Server-side reporting (for example an instructor view) would need the same rules; how to provide them is the backend team's choice, as in §0. Changing a threshold recomputes a student's history under the new rule, which is intended while the thresholds are provisional.

**Evidence records (item 11)** are computed by the engine from the same log, so the backend stores nothing extra for them:
- misconception records per student × objective × signature (an error pattern, or `subskill:<id>` when none applies), with the states suspected, probable, supported and resolved. **The transitions are the team's proposal, not the proposal document's, and are pending team confirmation** (`MISCONCEPTION_RULES` in `src/adaptive/fold.ts`): suspected on a first sign or a wrong skill-check answer; probable when the signature recurs in a new submission within the objective; supported when the remediation quick check for it is failed; resolved after its reinforcement, by an independent success on an activity of that objective first opened after the reinforcement, with no recurrence since. Records never change a competency status;
- abandonment: an activity attempted, not completed, whose last `activity_opened` / `activity_left` event is a leave after its last submission;
- first time each activity was seen (opened or attempted), used for "unseen" activities.

**Independent Competency Verification (item 4b; proposal Table 17, Evaluation D, R8).** Demonstrated Competency is reached only by passing verification, decided from facts in the log (never from the `context` a client sends):
- verification is **offered** when the objective reaches Applying Independently, or at once when the skill check is strong for it (the fast track, which can go straight to Demonstrated);
- it is **passed** by `verificationActivities` activities of the objective that were **unseen** when it was offered (first opened or attempted after that moment), Medium or Hard with at least one Hard (**all Hard** for an integrated objective), each completed **independently** (§4) within its first `verificationMaxSubmissions` evaluated submissions, with CAR over them of at least `verificationCar` (with today's content every criterion is mandatory, so a pass already meets it);
- an activity with more submissions, or any help, simply does not count, and another unseen activity can be used. E1 refuses nothing; the client marks tries that can still count as `context: "verification"` and turns help off for them (Table 15).
- "Unseen" relies on `activity_opened` (P2). A server that does not accept it yet makes "unseen" mean "not attempted before".

**Rules R4, R14 and R12 (item 6; proposal Table 12)**, computed by the engine from the log:
- **R4, reduce instructional assistance:** a guided success that used a level 2 or 3 hint keeps the recommended difficulty and lowers the next activity's maximum hint level by one (Easy 3 → 2, Medium 2 → 1), until the next activity of that objective is completed. (Reading chosen: one below the activity's usual maximum. The other reading, one below the level used, differs only for Easy after a level 2 hint.)
- **R14, excessive hint dependency:** when three of the last four successes in an objective are guided, the Concept Playground experiment for that objective is recommended (until it is run or the next submission there) and the next activity allows Level 1 hints only. Integrated objectives have no playground, so only the cap applies.
- **Reinforcement cycle and R12 (proposal Part E, steps 7–8):** a cycle is a short **round** of 1–3 reinforcement activities (it ends after `reinforceRoundPasses` passed, help allowed, or `reinforceRoundMax` attempted) followed by **one check** on an activity of the reinforcement path the student has **not seen** before the check became due, with **no help** (no hints, tutor, narration or references; T1 and T2 refuse). Passing the check verifies the reinforcement and reopens the interrupted challenge (R11). A failed check ends the cycle and a new round starts. After `remediationCycles` failed cycles (**R12**) the decision log flags the instructor (`instructor_consultation`), the reinforcement ends and the challenge reopens; if it then fails again on the same sub-skill, the remediation is released (stage `released`) instead of starting another cycle, and the challenge becomes ordinary practice. The round sizes and the cycle count are configurable and **pending team confirmation**. Only seen practice activities stay open during a check; they do not count toward it.

**Integrated challenges (item 8; proposal Table 18, R10)**, computed by the engine:
- **R10:** a challenge opens when every objective in its `requires` is at Applying Independently or better (the heap variants of IC-2 also need SO 3.3). The lock check on E1 (`activityAccess`) refuses a locked challenge with `ACTIVITY_LOCKED`, like any activity.
- A challenge never changes an objective's status, difficulty, regression or verification, and it is not part of the 345 (totals, SCR and CAR leave it out). It counts as **completed** when passed independently; challenges are treated as Hard practice (a Level 1 hint, which makes the try guided).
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
