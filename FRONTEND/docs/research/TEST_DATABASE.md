# Separate Supabase test project (D13)

Nothing in this document has been carried out on Supabase (see §6 for the Phase 6 status). Creating the project, and any change to a live database, needs separate
approval. Never use the production or the shared development database for these steps.

## 1. Create the project
1. In Supabase, create a **new** project (e.g. `cforge-test`), in the same region as development.
2. Keep its database password in a password manager. Do not paste it in chat, issues or commits.

## 2. Initialize (SQL editor of the test project, in this order)
1. `supabase/test/00_init_test_project.sql` (test-project marker)
2. `supabase/student_learning_state.sql`
3. `supabase/research_alignment.sql`
4. `supabase/password_reset.sql`
5. `supabase/email_verification.sql`
6. `supabase/formal_assessment.sql`
7. `supabase/ai_interactions.sql` (AI interaction metadata records, Phase 4, D28)
8. `supabase/lab_engagement.sql` (allows the `lab_left` laboratory engagement event, Phase 4)
9. `supabase/test/10_synthetic_data.sql` (refuses to run without the marker)

The integrity checks (`20_integrity_checks.sql`) expect all of these migrations. The same order has been run on a local
PostgreSQL engine (PGlite) and on an isolated PostgreSQL 17.12 server (the designated database's version) with the test
marker, where `DatabaseIntegrityTest` passed and the formal pre/post runtime test ran (Phase 4 report). Not yet on a
Supabase test project.

## 3. Configure the backend against it
1. Copy `BACKEND/cforge-backend/.env.test.example` to `.env.test` (ignored by git) and fill in the test project's values.
2. Start the grading service with `CFORGE_ALLOW_FIXTURE_FORMS=true` (fixture forms are for tests only) and
   `CFORGE_SOFTWARE_VERSION=<commit>`.
3. Start the backend with the `.env.test` values loaded (e.g. through the launcher you use for `.env`).

## 4. Tests that use it
- `mvn test` with `CFORGE_TEST_DB_URL` set runs `DatabaseIntegrityTest` (read-only checks in
  `supabase/test/20_integrity_checks.sql`; refuses a database without the marker). Without the variable it is skipped.
- Manual end-to-end research scenario (Phase 6): sign up synthetic students through the app (emails at
  `@cforge-synthetic.test`), authorize a formal session with `app.authorize_formal_session`, complete it, reset
  progress, and run the controlled extraction; confirm the formal records and historical events survive.

## 5. Clean up
`supabase/test/90_cleanup_synthetic.sql` removes only rows of `@cforge-synthetic.test` accounts, only on a database
carrying the test marker. Deleting the whole test project from the Supabase dashboard is also safe, as it holds no
real data.

## 6. Phase 6 status and exact setup steps (still to be done by the project owner)

**Status (4 December 2026):** the Supabase test project **does not exist yet**, and Phase 6 did not create it. Creating
a Supabase project needs the owner's Supabase account, and approval for a new hosted database. Instead, Phase 6 ran
every database-dependent test on an isolated local PostgreSQL 17 cluster (port 55432), set up as follows:
1. Initialized from §2 steps 1–8 in order, with the test marker.
2. `formal_assessment.sql` applied **there only**.
3. Synthetic accounts created through the API.
4. Fixture forms FX-A / FX-B enabled by `CFORGE_ALLOW_FIXTURE_FORMS=true` on the grading service.

Results: PHASE6_TEST_RESULTS.md #4, #11–#16. Step 9 (`10_synthetic_data.sql`) was not needed, because the drivers create
their own synthetic accounts. Until the hosted test project is set up and the same drivers pass against it, the Supabase
row in the traceability matrix stays **Blocked**.

Exact steps once approved:
1. **Create the project.**
   - In the Supabase dashboard, choose New project, with a name like `cforge-test`, in the same region as the
     designated project.
   - Generate a strong database password and store it in a password manager only.
   - Check that the project's Postgres version is 17, like the designated database (Settings → Infrastructure).
2. **Mark it as a test project first.** In the SQL editor, run `supabase/test/00_init_test_project.sql`, then confirm
   that `select to_regclass('app.test_environment')` returns a value.
3. **Apply the migrations** in §2 order (steps 2–8). Run each file as one statement batch and stop at the first error.
4. **Check integrity.**
   - Copy `BACKEND/cforge-backend/.env.test.example` to `.env.test`. It is ignored by git through `.env.*`.
   - Fill in `CFORGE_TEST_DB_URL` (JDBC URL with `sslmode=require`) and the `SUPABASE_DB_*` values of the **test**
     project. `GEMINI_API_KEY` can stay empty (`CFORGE_AI_ENABLED=false`).
   - Run `mvn test -Dtest=DatabaseIntegrityTest` with the variable set. Expected: 13 of 13 pass.
5. **Run the services against it.**
   - Grading service: `CFORGE_ALLOW_FIXTURE_FORMS=true`.
   - Backend: started with the `.env.test` values.
   - SMTP: a test mailbox you control, or a local sink. The designated project's SMTP settings are not needed.
6. **Repeat the Phase 6 runtime checks** (auth, formal, engagement, Phase 5 scenario suite) against this backend. The
   drivers refuse a database without the marker. Compare with `phase6-evidence/`.
7. **Clean up:** run `90_cleanup_synthetic.sql`, or delete the project.

8. **Manual cross-device email test (optional, project owner):** with `.env.test` filled in (including
   `CFORGE_TEST_DB_URL` with `user=` equal to `SUPABASE_DB_USERNAME`), `BACKEND/Start-CForge-LanTest.ps1 -LanIp <PC Wi-Fi
   address>` serves this test database to a phone on the same private Wi-Fi. It refuses a database without the marker,
   or the database of `.env`. Steps: `BACKEND/CROSS-DEVICE-LAN-TEST.md`; results pending manual validation.

**Phase 6 completion (4 December 2026):** still not created. The steps above are complete and need only the owner's
Supabase account and approval; this stays the blocker for the hosted-database rows of the traceability matrix. No
password or key is needed in any conversation: every value goes into the git-ignored `.env.test` locally.

Never run steps 2–7 against the designated research database. The marker check in the drivers and in
`DatabaseIntegrityTest` is there to prevent exactly that.
