# CForge Spring Boot backend

Implements the CForge HTTP API and optional admin dashboard endpoints. The internal Node grading service is a pinned copy of the frontend content and grading modules with an HTTP adapter; the tutor is simulated, not an external AI service.

## Requirements

Java 17, Maven 3.9+, Node 22.12+, and a Supabase PostgreSQL database. The CForge project already has the student-learning-state migration applied; for another database, run supabase/student_learning_state.sql once. The existing learning_objectives table is not used by the catalogue (the pinned TypeScript content is the catalogue source of truth).

For the optional admin dashboard, apply `supabase/admin_dashboard.sql` and configure the server-only `CFORGE_ADMIN_EMAILS` allowlist. See [`../ADMIN-DASHBOARD.md`](../ADMIN-DASHBOARD.md) for access setup, features and data-retention behavior.

## Local setup (PowerShell)

From BACKEND/cforge-backend:

    Copy-Item .env.example .env
    notepad .env

In Supabase Dashboard > Connect > Session pooler, use the exact host and username provided there. Use port 5432, database postgres, sslmode=require, and your database password. Set both secrets to different cryptographically random strings (minimum 32 bytes). For example, run this command separately for each secret:

    $bytes = New-Object byte[] 32
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    [Convert]::ToBase64String($bytes)

Never commit .env. For local development Spring reads it from its working directory.

In terminal 1, from BACKEND/grading-service:

    npm ci
    $env:CFORGE_GRADING_SECRET = Read-Host "Enter the same grading secret"
    npx tsx src/server-main.ts

In terminal 2, from BACKEND/cforge-backend:

    mvn test
    mvn spring-boot:run

Spring listens on 8080; the grading server binds to 127.0.0.1:8081. The frontend accepts `VITE_API_MODE=api` and `VITE_API_BASE_URL=http://localhost:8080` in a local, ignored `.env` file. The CForge frontend includes the optional admin dashboard; configure its backend allowlist before opening the admin route.

## Security and limitations

JWTs are signed with HS256 and expire after 12 hours; sessions are checked against the database and revoked on logout. Passwords are hashed with BCrypt. Each data operation scopes queries to the authenticated student; tables are private, with RLS enabled and direct client roles revoked. Use HTTPS in deployed environments, a restricted database role, rate limiting, request limits and grading-process isolation before production. The grading adapter uses the existing C-subset interpreter, not native execution. The frontend source repository already contains mock-mode answers; this change cannot make those answers private. No deployment or live end-to-end test has been performed. Treat this implementation as a development integration candidate, not a production-ready release.
