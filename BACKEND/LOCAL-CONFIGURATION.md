# Local CForge backend configuration (Windows)

Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\BACKEND\Start-CForge.ps1`.
On the first run, enter Supabase, SMTP and optional Gemini credentials. The launcher stores nonsecret settings and DPAPI-encrypted SecureString values in `%LOCALAPPDATA%\CForge\backend-config.clixml` (outside the Git repository and OneDrive). On subsequent runs, it loads them automatically and starts both services after the existing dependency and Maven test checks.

To change credentials, stop both backend services and run the same command with `-Configure`. Press Enter to keep existing values, including passwords and the API key. Enter replacements only for fields that changed. Selecting no for Gemini disables it and removes the saved Gemini key. All values are validated before replacing the saved configuration. A new JWT signing secret is still generated on each launch, so users must sign in again after restart.

To remove the saved configuration (services already running are unaffected), run:
```powershell
Remove-Item -LiteralPath "$env:LOCALAPPDATA\CForge\backend-config.clixml"
```
Then rerun the launcher to enter new credentials. Each teammate must configure their own Windows account on their own computer. Do not share this file or upload it to GitHub. DPAPI normally binds encrypted secrets to the Windows user and machine; it does not protect against malware or code running as that user. Secrets are decrypted into the Spring Boot process environment at runtime. This is for local development, not a production secret manager.

The launcher was source-reviewed, but Windows PowerShell runtime validation must be performed locally.

## Changing to a different Supabase project

The launcher accepts the default Supabase shared Session pooler username for any project (postgres.<20-character-project-ref>). Copy the exact hostname and username from the new project's Connect > Session pooler dialog (port 5432, database postgres). Do not infer the host from the region. Run with -Configure, replace both database fields, and enter the new database password. A changed host or username requires a fresh password. Keep the existing SMTP and Gemini configuration by pressing Enter for those prompts if unchanged. The new configuration replaces the previous local configuration; the old database itself is not changed.

For an empty database, run the existing SQL files in BACKEND/cforge-backend/supabase in this order: student_learning_state.sql, email_verification.sql, research_alignment.sql, password_reset.sql. These create the backend tables, not a copy of old student data. The application uses the private app schema via JDBC, not Supabase Auth or the public Data API. Keep the old database until a separately authorized data migration is verified if existing accounts or research records need to be retained. Use organization invitations for teammate dashboard access rather than sharing the Supabase account login. Each authorized local backend developer configures their own Windows user once. Do not put a database password in frontend code or Git.
