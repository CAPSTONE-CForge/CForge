# CForge admin dashboard

The admin dashboard reads and manages CForge data through the Spring Boot API. The browser never connects directly to Supabase.

## Enable access

1. Apply `cforge-backend/supabase/admin_dashboard.sql` to the intended Supabase database. It adds `students.disabled_at` and the mutation audit table. The migration is not applied remotely by this code change.
2. Set `CFORGE_ADMIN_EMAILS` in the backend's private environment to a comma-separated list of existing, verified CForge account emails, for example:

   ```text
   CFORGE_ADMIN_EMAILS=admin@example.com
   ```

3. Restart the backend and sign in to CForge with an account on the allowlist. Open **Admin dashboard** from the app navigation.

An empty allowlist denies everyone. Authorization is enforced on every API request by the backend, in addition to requiring a valid, active, verified session. Do not put database credentials or the allowlist in frontend environment variables or source files.

## Dashboard features

- Overview of account, verification and account-creation counts.
- Search and pagination for accounts, with account status and activity summaries.
- Per-account progress, formal assessment and AI interaction records. Formal and AI record views require their respective optional migrations (`formal_assessment.sql` and `ai_interactions.sql`).
- CSV export of the currently visible account page.
- Disable/restore accounts. Disabling revokes current sessions and prevents sign-in.
- Reset progress using the existing archival behavior. Settings and formal/AI research records are retained.
- Delete ordinary account data. Deletion is blocked when formal sessions, formal submissions or AI interaction records exist. The admin account currently in use cannot be disabled or deleted.
- Account mutations are recorded in `app.admin_audit_log`; audit entries do not reference accounts with foreign keys, so deletion history remains available.

The dashboard displays sensitive personal information and student work. Restrict the allowlist, use HTTPS in deployed environments, and use an appropriately restricted backend database role. Do not expose the database connection or admin API to untrusted clients.

## Verification

Run backend tests from `BACKEND/cforge-backend` with `mvn test`, and frontend checks from `FRONTEND` with `npm run check`.
