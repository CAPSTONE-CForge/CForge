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
