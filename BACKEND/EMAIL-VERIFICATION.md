# Email verification integration

Frontend contract: CARCUEVA_BRANCH commit 72ade573bd2b11e07ff47d4ab86f582c761eed2f. Backend only; no frontend changes. The launcher creates a new detached worktree CForge-frontend-research-aligned to avoid overwriting an older local frontend.

The backend uses its own existing student accounts and signed sessions, not Supabase Auth. Spring Boot sends a real verification email via SMTP. Supabase stores the verified flag and SHA-256 token hashes, not raw tokens. All accounts (including demo-tagged accounts) must verify; there is no demo bypass. Existing accounts start unverified and keep all saved progress. Sign in, then resend a verification email.

Endpoints:
- POST /api/v1/auth/register: 201 {status:"pending_verification", email, session}
- POST /api/v1/auth/verification/resend: authenticated, 204
- POST /api/v1/auth/verify-email: unauthenticated, 200 {status:"verified"} (no session since Phase 6, B6-12: the link verifies, it does not sign in)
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
4. Register with a new address you control. Open the email in the same computer's browser. Click the link. The registering tab continues to the dashboard by itself with its own session; any other browser or device that opens the link is only told that the address is verified and to return to the computer where the student registered (Phase 6, B6-12/B6-13). Localhost links do not work from another device: for a phone test on a private Wi-Fi use Start-CForge-LanTest.ps1 and CROSS-DEVICE-LAN-TEST.md (TEST database only). For deployed environments configure CFORGE_FRONTEND_URL to the public HTTPS frontend origin and appropriate SMTP credentials.
5. Test login, resend, change email and protected access. Test-CForge.ps1 and Test-FrontendApi.ps1 now prompt for a NEW address you control and ask you to open the real email before continuing; they reset only the newly created test account's progress.

The live Supabase migration is already applied to CForge. For new databases apply student_learning_state.sql, email_verification.sql, research_alignment.sql, then password_reset.sql. SMTP send failures roll back registration or email change so no success response is returned on failure. SMTP credentials and delivery are not verified by /health; test real mail. Production needs global/IP-based abuse controls, reliable queued delivery, and HTTPS. Per-account rate limits alone do not stop account-creation spam. No runtime test was executed remotely.

## SMTP troubleshooting

If registration reports "Could not send the verification email", check the Spring Boot terminal for "Verification email delivery failed". The server logs only exception types and possible SMTP status codes, not raw exception messages, email addresses, passwords or tokens. From PowerShell, run `Test-NetConnection smtp.gmail.com -Port 587` for Gmail. If TCP fails, check the network/firewall; if authentication fails (e.g. 535 or 534), confirm the sender and its Google app password. TLS errors require checking Java trust configuration and the system clock. Do not disable TLS or share passwords. The health endpoint does not verify SMTP. The registration rolls back on a mail exception; retry after fixing the provider configuration.

### SMTP socket timeout

The launcher now defaults to implicit TLS (port 465), with STARTTLS (587) available at the port prompt. It selects the correct TLS mode for the chosen port. The connection timeout defaults to 20 seconds; read/write timeouts to 30 seconds. Certificate and hostname validation remain enabled. Check TCP with `Test-NetConnection smtp.gmail.com -Port 465`. TCP success alone does not prove SMTP/TLS/authentication works. If both ports time out, try a different trusted network or mobile hotspot before changing providers. No automatic resend is attempted after a timeout because the provider may already have accepted the message.

## Automatic continuation on the registering computer (A6, revised in Phase 6)

Phase 6 (B6-12, B6-13) replaced the earlier behaviour, where opening the link issued a new session in whatever browser opened it. Now the verification service consumes the token under the existing student row lock and returns only {status:"verified"}: no session is issued, so neither the phone nor any other browser is authenticated by the link. Used, expired, unknown and replaced tokens are refused (409 for used links). The registering tab keeps its own pending session and polls A7 every five seconds while visible (at once when it becomes visible again or another tab in the same browser opens the link); when its own account is verified it loads the dashboard with that session. If that session has ended (expiry, sign-out, backend restart with a new signing key), the tab shows the sign-in page with a note instead of polling on. Temporary connection failures are retried quietly by the polling tab; the link page shows "The link could not be checked" with Try again, and the link stays valid until it is used.

Test: Test-VerificationLink.ps1 checks this through the API (the link returns no session; the original session sees the verified flag). The manual phone test is in CROSS-DEVICE-LAN-TEST.md and is pending manual validation by the project owner. Before production, review account pre-registration abuse, rate limits and link handling by email security scanners (a scanner that opens the link verifies the address but, since B6-12, signs nobody in).

## Sign in on a second device after verification

After a valid link is opened on a signed-out phone or other browser, the confirmation page offers **Continue to CForge** with the normal email and password fields. It uses the existing `/api/v1/auth/login` endpoint and opens the dashboard after successful authentication. The registering browser still continues automatically using its pending session. A verification link alone never authenticates a new device (B6-12), and wrong credentials must not grant access. No SQL migration or API contract change is required. Use a reachable HTTPS frontend for real cross-device use; the existing LAN test launcher is for isolated development only.
