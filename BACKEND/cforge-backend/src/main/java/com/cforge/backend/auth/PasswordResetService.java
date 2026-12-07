package com.cforge.backend.auth;

import com.cforge.backend.api.ApiFailure;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

/**
 * Forgot password and the reset link, continued like email verification (same browser and cross-device).
 *
 * <p>The browser that asks for a reset receives a random request id (A9). Only its hash is stored, on the reset row, and
 * only when the account exists; an unknown email gets an id too, so the answer never tells whether an account exists.
 * <ul>
 *   <li>The waiting Forgot-password page polls A13 with that id and learns when the password has been changed.
 *   <li>The link (A10) sets the new password wherever it is opened. It returns a session only when it is sent with the
 *       same request id, which proves it is the browser that asked. Any other device (the phone the email was read on)
 *       is told to return to the computer, which then asks for the new password.
 * </ul>
 * A polling tab is never signed in by someone else's reset: anyone can ask for a reset of any address, so signing the
 * asking tab in after the owner used the link would hand the account to whoever asked.
 */
@Service
public class PasswordResetService {
    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);
    private static final String TOKEN = "^[A-Za-z0-9_-]{43}$";
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final VerificationService mail;
    private final TransactionTemplate tx;
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(12);
    private final SecureRandom random = new SecureRandom();

    public PasswordResetService(JdbcTemplate db, ObjectMapper json, VerificationService mail,
                                PlatformTransactionManager manager) {
        this.db = db;
        this.json = json;
        this.mail = mail;
        tx = new TransactionTemplate(manager);
    }

    // Rate-limit both existent and nonexistent addresses, without persisting raw unknown emails.
    private void admit(String emailHash) {
        tx.executeWithoutResult(status -> {
            // A global transaction lock also serializes quota checks across backend instances.
            db.query("select pg_advisory_xact_lock(180024681)", (rs,n) -> 1);
            db.update("delete from app.password_reset_requests where requested_at < now() - interval '1 hour'");
            long now = Instant.now().getEpochSecond();
            Timestamp latest = db.queryForObject("select max(requested_at) from app.password_reset_requests where email_hash=?",
                    Timestamp.class, emailHash);
            Integer count = db.queryForObject("select count(*) from app.password_reset_requests where email_hash=?",
                    Integer.class, emailHash);
            Integer total = db.queryForObject("select count(*) from app.password_reset_requests", Integer.class);
            long wait = latest == null ? 0 : latest.toInstant().plusSeconds(60).getEpochSecond() - now + 1;
            if (count != null && count >= 5 || total != null && total >= 100) wait = Math.max(wait, 3600);
            if (wait > 0) throw new ApiFailure(429, "RATE_LIMITED", "Please wait before requesting another reset email.",
                    json.createObjectNode().put("retryAfterSec", wait));
            db.update("insert into app.password_reset_requests(email_hash) values (?)", emailHash);
        });
    }

    private String randomToken() {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    /** A9. Returns {requestId} for every accepted request: known or unknown email, sent or failed mail alike. */
    public ObjectNode forgot(JsonNode input) {
        String email = VerificationService.normalizeEmail(input);
        admit(VerificationService.digest(email));
        String requestId = randomToken();
        tx.executeWithoutResult(status -> {
            var students = db.query("select id from app.students where email=? for update",
                    (row,n) -> row.getObject("id", UUID.class), email);
            if (students.isEmpty()) return;
            UUID student = students.get(0);
            String token = randomToken();
            db.update("update app.password_resets set invalidated_at=now() where student_id=? and used_at is null and invalidated_at is null", student);
            db.update("insert into app.password_resets(token_hash,student_id,email,expires_at,request_hash) values (?,?,?,now()+interval '1 hour',?)",
                    VerificationService.digest(token), student, email, VerificationService.digest(requestId));
            try {
                mail.sendResetEmail(email, token);
            } catch (MailException e) {
                log.warn("Password reset delivery failed: {}", VerificationService.mailFailureSummary(e));
                // Same response for nonexistent accounts or mail errors.
                status.setRollbackOnly();
            }
        });
        return json.createObjectNode().put("requestId", requestId);
    }

    /**
     * A13. "reset" once the password of the account this request was made for has been changed through a reset link
     * sent after the request (this request's link or a newer one); otherwise "pending". An unknown or made-up id is
     * always "pending", like a request for an address without an account.
     */
    public ObjectNode status(JsonNode input) {
        String requestId = requestId(input);
        if (requestId == null) throw invalid();
        Boolean reset = db.queryForObject("""
                select exists (
                  select 1 from app.password_resets r
                  join app.password_resets u on u.student_id = r.student_id
                  where r.request_hash = ? and u.used_at is not null and u.sent_at >= r.sent_at)
                """, Boolean.class, VerificationService.digest(requestId));
        return json.createObjectNode().put("status", Boolean.TRUE.equals(reset) ? "reset" : "pending");
    }

    private static String requestId(JsonNode input) {
        JsonNode value = input.path("requestId");
        return value.isTextual() && value.asText().matches(TOKEN) ? value.asText() : null;
    }

    private record Reset(String email, Timestamp expires, Timestamp used, Timestamp invalidated, String requestHash) {}

    /** The student whose password was reset, and whether the link was opened in the browser that asked for it. */
    public record Outcome(UUID student, boolean sameBrowser) {}

    /** A10. Sets the new password from a reset link and ends every session. */
    @Transactional
    public Outcome reset(JsonNode input) {
        JsonNode value = input.path("token");
        if (!value.isTextual() || !value.asText().matches(TOKEN)) throw invalid();
        String next = AuthService.newPassword(input);
        String hash = VerificationService.digest(value.asText());
        var owners = db.query("select student_id from app.password_resets where token_hash=?",
                (row,n) -> row.getObject("student_id", UUID.class), hash);
        if (owners.isEmpty()) throw invalid();
        UUID student = owners.get(0);
        var emails = db.query("select email from app.students where id=? for update", (row,n) -> row.getString("email"), student);
        if (emails.isEmpty()) throw invalid();
        var links = db.query("select email,expires_at,used_at,invalidated_at,request_hash from app.password_resets where token_hash=?",
                (row,n) -> new Reset(row.getString("email"),row.getTimestamp("expires_at"),row.getTimestamp("used_at"),
                        row.getTimestamp("invalidated_at"),row.getString("request_hash")), hash);
        if (links.isEmpty()) throw invalid();
        Reset link = links.get(0);
        if (link.used()!=null || link.invalidated()!=null || !link.email().equals(emails.get(0))) throw invalid();
        if (!link.expires().toInstant().isAfter(Instant.now())) throw new ApiFailure(410,"BAD_REQUEST","This reset link has expired.");
        db.update("update app.students set password_hash=? where id=?", passwords.encode(next), student);
        db.update("update app.password_resets set used_at=now() where token_hash=?", hash);
        db.update("update app.password_resets set invalidated_at=now() where student_id=? and used_at is null and invalidated_at is null", student);
        db.update("update app.email_verifications set invalidated_at=now() where student_id=? and used_at is null and invalidated_at is null", student);
        db.update("delete from app.sessions where student_id=?", student);
        return new Outcome(student, sameBrowser(requestId(input), link.requestHash()));
    }

    static boolean sameBrowser(String requestId, String storedHash) {
        if (requestId == null || storedHash == null) return false;
        return MessageDigest.isEqual(VerificationService.digest(requestId).getBytes(StandardCharsets.US_ASCII),
                storedHash.getBytes(StandardCharsets.US_ASCII));
    }

    private ApiFailure invalid() {
        return new ApiFailure(400,"BAD_REQUEST","This reset link is invalid or has already been used.");
    }
}
