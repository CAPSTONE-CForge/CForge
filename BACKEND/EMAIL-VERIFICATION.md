# Email verification integration

Frontend contract: CARCUEVA_BRANCH commit 72ade573bd2b11e07ff47d4ab86f582c761eed2f. Backend only; no frontend changes. The launcher creates a new detached worktree CForge-frontend-research-aligned to avoid overwriting an older local frontend.

The backend uses its own existing student accounts and signed sessions, not Supabase Auth. Spring Boot sends a real verification email via SMTP. Supabase stores the verified flag and SHA-256 token hashes, not raw tokens. All accounts (including demo-tagged accounts) must verify; there is no demo bypass. Existing accounts start unverified and keep all saved progress. Sign in, then resend a verification email.

Endpoints:
- POST /api/v1/auth/register: 201 {status:"pending_verification", email, session}
- POST /api/v1/auth/verification/resend: authenticated, 204
- POST /api/v1/auth/verify-email: unauthenticated, 200 {status:"verified", session:SessionDTO}
- GET /api/v1/auth/verification-status: authenticated, {verified}
- PUT /api/v1/auth/pending-email: authenticated, 204
- /auth/me and login return emailVerified.
- Learning endpoints reject unverified accounts with 403 EMAIL_NOT_VERIFIED.
- Resend: 60-second cooldown, 5 messages per account per hour, Retry-After on 429.
- Links expire in 24 hours; new links invalidate older links; used links return 409.

## Start locally
1. Stop older frontend, Spring Boot and grading terminals. Pull ALVARADO_BRANCH.
2. Run Start-CForge.ps1. Enter the database details, SMTP sender address and app password locally. For Gmail use smtp.gmail.com port 465 with implicit TLS or 587 with STARTTLS, an account with 2-step verification and an app password if available. Never paste secrets in chat or commit them. The SMTP sender can be one dedicated account; recipients are dynamically taken from the student's registration email.
3. Run Start-Frontend.ps1, then open http://localhost:5173.
4. Register with a new address you control. Open the email in the same computer's browser. Click the link; a successful response creates a fresh 12-hour JWT session and automatically opens the dashboard, including in a fresh browser. Localhost links do not work from another device. For deployed environments configure CFORGE_FRONTEND_URL to the public HTTPS frontend origin and appropriate SMTP credentials.
5. Test login, resend, change email and protected access. Test-CForge.ps1 and Test-FrontendApi.ps1 now prompt for a NEW address you control and ask you to open the real email before continuing; they reset only the newly created test account's progress.

The live Supabase migration is already applied to CForge. For new databases apply student_learning_state.sql, email_verification.sql, research_alignment.sql, then password_reset.sql. SMTP send failures roll back registration or email change so no success response is returned on failure. SMTP credentials and delivery are not verified by /health; test real mail. Production needs global/IP-based abuse controls, reliable queued delivery, and HTTPS. Per-account rate limits alone do not stop account-creation spam. No runtime test was executed remotely.

## SMTP troubleshooting

If registration reports "Could not send the verification email", check the Spring Boot terminal for "Verification email delivery failed". The server logs only exception types and possible SMTP status codes, not raw exception messages, email addresses, passwords or tokens. From PowerShell, run `Test-NetConnection smtp.gmail.com -Port 587` for Gmail. If TCP fails, check the network/firewall; if authentication fails (e.g. 535 or 534), confirm the sender and its Google app password. TLS errors require checking Java trust configuration and the system clock. Do not disable TLS or share passwords. The health endpoint does not verify SMTP. The registration rolls back on a mail exception; retry after fixing the provider configuration.

### SMTP socket timeout

The launcher now defaults to implicit TLS (port 465), with STARTTLS (587) available at the port prompt. It selects the correct TLS mode for the chosen port. The connection timeout defaults to 20 seconds; read/write timeouts to 30 seconds. Certificate and hostname validation remain enabled. Check TCP with `Test-NetConnection smtp.gmail.com -Port 465`. TCP success alone does not prove SMTP/TLS/authentication works. If both ports time out, try a different trusted network or mobile hotspot before changing providers. No automatic resend is attempted after a timeout because the provider may already have accepted the message.

## Automatic sign-in (A6)

The verification service consumes the token under the existing student row lock; AuthService issues a normal revocable session in the same transaction. Used, expired, unknown and replaced tokens cannot create a session. The new frontend polls A7 every five seconds while visible; existing pending sessions remain usable and see the verified flag after success. No schema migration is required. The frontend's mock mode is unaffected; real API demo-tagged accounts still verify. The latest frontend expects an optional session for backward compatibility; this backend supplies it. Before production, review account pre-registration abuse (an unsolicited registration link should not be clicked), rate limits and email link handling by security scanners. The link acts as a sign-in credential until redeemed and must not be shared.

To test, register with an unused address you own. Open the link once in a private window on the same computer. Verify automatic dashboard entry, then open the same link in a separate signed-out browser: it must not issue another login. The original registration tab should advance when visible. A7 uses the existing authenticated status endpoint and accepts normal polling without a new rate limit. See Test-VerificationLink.ps1 for a direct API check without opening the email in a browser first.
