# Manual cross-device email verification test (private Wi-Fi only)

**Status: PENDING MANUAL VALIDATION.** The project owner performs this test. Nothing here has been run with real email or
a phone yet. Record the results in the table in §6. Until the owner confirms them, PHASE6_TEST_RESULTS.md and
PHASE6_REPORT.md list the test as pending.

## What is being tested
1. You register on the **PC** and open the emailed link on the **phone**.
2. The phone shows only:
   - **"Email Verified Successfully!"**
   - "Your email address has been verified. Please return to the computer where you registered. You will be
     automatically logged in to CForge."
   - "You may now close this page."
3. The phone is **not** signed in and does not open the dashboard.
4. The PC tab that registered continues to the dashboard by itself, without the password being entered again.
5. Expired registration sessions, invalid links, used links and temporary connection failures are handled.

How it works (B6-12, B6-13):
- `POST /auth/verify-email` verifies the address and returns only `{status: "verified"}`. It issues no session, so no
  browser or device is authenticated by the link.
- The PC tab keeps its own pending registration session. It asks `GET /auth/verification-status` every 5 seconds while
  it is visible, and at once when it becomes visible again, or when another tab in the same browser opens the link.
- When the server says this session's own account is verified, the PC loads the dashboard with the session it already
  holds.

## 1. Safeguards (enforced by the launcher)
- **Database:** the separate TEST database from `BACKEND/cforge-backend/.env.test`, never `.env`.
  - The launcher refuses to start unless `DatabaseIntegrityTest` (read-only) passes, which requires the test marker
    `app.test_environment`.
  - It also refuses a database that has the same host and user as `.env`.
  - The designated research database is never contacted.
- **Network:** only a private IPv4 address of this PC (10.x, 172.16–31.x, 192.168.x), on a Wi-Fi whose Windows
  profile is **Private**.
  - The backend listens on that address only. The grading service stays on loopback (127.0.0.1).
  - No port forwarding, tunnel or public hosting is used.
- **Links:** plain `http://` links are accepted only for that private address, through
  `CFORGE_ALLOW_PRIVATE_HTTP_LINKS=true`, which is set by this launcher only (off by default, B6-20). Host names and
  public addresses still require HTTPS.
- **Gemini:** off. Nothing is saved, and every secret stays in the service windows' environment.

## 2. Before you start
1. **A TEST database.** Follow FRONTEND/docs/research/TEST_DATABASE.md §6 steps 1–3. Any PostgreSQL 17 database with
   the test marker and the migrations of §2 steps 1–8 works; the hosted Supabase test project is still to be created
   (the §5 blocker).
2. **`BACKEND/cforge-backend/.env.test`**, copied from `.env.test.example` (git ignores it). Fill it in yourself, in
   your editor, and never paste the values into chat:
   - `SUPABASE_DB_URL`, `SUPABASE_DB_USERNAME`, `SUPABASE_DB_PASSWORD`: the TEST database.
   - `CFORGE_TEST_DB_URL`: the same database, with `user=` equal to `SUPABASE_DB_USERNAME`, and `password=`.
   - `SMTP_HOST`, `SMTP_PORT` (465 or 587), `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM`: a sender mailbox you control.
     It can be the same sender you use in `.env`.
   - The other keys in the file are ignored by this launcher: it generates the secrets and sets the URLs itself.
3. **A home or personal Wi-Fi, set to Private.** Use Settings → Network & internet → Wi-Fi → (your network) → Network
   profile type → **Private**.
   - On 4 December 2026 this PC's Wi-Fi was **Public**, and the launcher refuses to start in that state.
   - Do not use school or public Wi-Fi. Their "client isolation" usually blocks phone-to-PC traffic anyway.
4. **The PC's address:** run `ipconfig`, find the "Wireless LAN adapter Wi-Fi" section, and note the IPv4 Address,
   e.g. `192.168.1.23`.
5. **Firewall (admin PowerShell, once):**
   ```powershell
   New-NetFirewallRule -DisplayName 'CForge LAN test' -Direction Inbound -Protocol TCP -LocalPort 5173,8080 -Profile Private -RemoteAddress LocalSubnet -Action Allow
   ```
   If Windows asks whether Java or Node.js may use the network, allow **Private networks only**.
6. **The phone** is on the same Wi-Fi, with mobile data off so it does not reach out another way.
7. **The mailbox.** Use an email address you own that has not been registered in the TEST database. Read its mail on the
   phone.

## 3. Start
From the CForge folder, in a normal (non-admin) PowerShell:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\BACKEND\Start-CForge-LanTest.ps1 -LanIp 192.168.1.23
```
The launcher:
1. checks the address, the network profile and the ports;
2. runs the read-only marker check;
3. opens two windows, "CForge LAN test - grading" and "CForge LAN test - backend";
4. waits for the backend;
5. builds the checked frontend bundle for `http://<LanIp>:8080` and serves it at `http://<LanIp>:5173`.

Leave all three windows open.

**On the PC, use `http://<LanIp>:5173`, not `http://localhost:5173`.** The backend accepts requests only from that
address, and the emailed link points to it.

## 4. Test cases

| # | Steps | Expected |
|---|---|---|
| C1 | PC: open `http://<LanIp>:5173`, register with your address, and leave the "Verify your email address" page open and visible. | Pending page; email received on the phone within about a minute. |
| C2 | Phone: open the newest email and tap the link. | Phone shows exactly the three texts in "What is being tested", and nothing else happens: no dashboard, no sign-in. |
| C3 | Phone: open `http://<LanIp>:5173` in the same browser. | Sign-in page. The phone holds no session. |
| C4 | PC: watch the pending tab, without typing anything. | Within about 5 seconds: "Email verified" and the dashboard. No password asked. |
| C5 | Phone: tap the same link again. | "Already verified": "This email address is already verified. If you registered on another computer, return to it: CForge continues there by itself. Otherwise, sign in." Still not signed in. |
| C6 | Phone: open the link with one character of the token changed (edit the address bar). | "Link not valid". Not signed in. |
| C7 | PC: register another new address, wait for the 60-second timer, and click "Resend email". Phone: open the **older** of the two emails. | "Link not valid" (a newer link replaced it). The newest link then behaves as C2 + C4. |
| C8 | Hidden tab: register, minimise the PC browser or switch tabs, open the link on the phone, wait a minute, then bring the PC tab back. | The PC continues as soon as the tab is visible again. |
| C9 | Temporary connection failure (phone): register on the PC. In the **backend window** press Ctrl+C (answer Y). Phone: open the link. Then in the same backend window run `mvn spring-boot:run` and wait for "Started". Phone: tap **Try again**. | While the backend is down the phone shows "The link could not be checked", with "Check your connection, then try again. The link stays valid until it is used." After Try again: "Email Verified Successfully!". The PC tab, which retried quietly meanwhile, continues as in C4. (Re-running in the same window keeps its settings, so the PC session stays valid.) |
| C10 | Expired registration session (PC): register on the PC. Stop everything (Ctrl+C in the launcher window; close both service windows) and start the launcher again: every restart creates a new signing key, so the old session is no longer valid. Phone: open the link. | Phone: "Email Verified Successfully!". PC: the pending tab goes to the sign-in page with "Your sign-in session on this browser has ended. If you have verified your email, sign in to continue." Signing in with the password works, and the phone was never signed in. |
| C11 | Sign out on the PC's pending page, then open the link on the phone. | Phone: "Email Verified Successfully!". PC stays signed out until you sign in. |
| C12 (optional) | Expired link: wait more than 24 hours before opening a link. Or, **on the TEST database only**, in its SQL editor: `update app.email_verifications set expires_at = now() - interval '1 minute' where used_at is null and email = '<your test address>';` | "Link expired": "This link is older than 24 hours. Ask for a new one." Not signed in. |

What must never happen in any case: the phone reaches the dashboard, or any browser other than the registering one is
signed in.

## 5. Stop and clean up
1. Press Ctrl+C in the launcher window, then close the two service windows.
2. Remove the firewall rule (admin PowerShell): `Remove-NetFirewallRule -DisplayName 'CForge LAN test'`.
3. If you like, set the Wi-Fi back to Public.
4. The accounts you created exist only in the TEST database, with your own address.
   - They are not research data. Remove them with SQL on the TEST database, or delete the test project.
   - `90_cleanup_synthetic.sql` removes only `@cforge-synthetic.test` accounts, not these.

## 6. Results (filled in by the project owner)

| Case | Date | Phone / browser | Result | Notes |
|---|---|---|---|---|
| C1–C12 | | | pending manual validation | |

Real email delivery (SMTP to a real mailbox) is part of C1. It is also **pending manual validation**, and is not
claimed anywhere until it is recorded here.
