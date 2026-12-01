package com.cforge.backend.auth;

import com.cforge.backend.api.ApiFailure;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.MailException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

@Service
public class PasswordResetService {
    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);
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

    public void forgot(JsonNode input) {
        String email = VerificationService.normalizeEmail(input);
        admit(VerificationService.digest(email));
        tx.executeWithoutResult(status -> {
            var students = db.query("select id from app.students where email=? for update",
                    (row,n) -> row.getObject("id", UUID.class), email);
            if (students.isEmpty()) return;
            UUID student = students.get(0);
            byte[] bytes = new byte[32];
            random.nextBytes(bytes);
            String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
            db.update("update app.password_resets set invalidated_at=now() where student_id=? and used_at is null and invalidated_at is null", student);
            db.update("insert into app.password_resets(token_hash,student_id,email,expires_at) values (?,?,?,now()+interval '1 hour')",
                    VerificationService.digest(token), student, email);
            try {
                mail.sendResetEmail(email, token);
            } catch (MailException e) {
                log.warn("Password reset delivery failed: {}", VerificationService.mailFailureSummary(e));
                // Same 204 response for nonexistent accounts or mail errors.
                status.setRollbackOnly();
            }
        });
    }

    private record Reset(String email, Timestamp expires, Timestamp used, Timestamp invalidated) {}

    /** Sets the new password from a reset link and ends every session. Returns the student, so the caller can sign them in. */
    @Transactional
    public UUID reset(JsonNode input) {
        JsonNode value = input.path("token");
        if (!value.isTextual() || !value.asText().matches("^[A-Za-z0-9_-]{43}$")) throw invalid();
        String next = AuthService.newPassword(input);
        String hash = VerificationService.digest(value.asText());
        var owners = db.query("select student_id from app.password_resets where token_hash=?",
                (row,n) -> row.getObject("student_id", UUID.class), hash);
        if (owners.isEmpty()) throw invalid();
        UUID student = owners.get(0);
        var emails = db.query("select email from app.students where id=? for update", (row,n) -> row.getString("email"), student);
        if (emails.isEmpty()) throw invalid();
        var links = db.query("select email,expires_at,used_at,invalidated_at from app.password_resets where token_hash=?",
                (row,n) -> new Reset(row.getString("email"),row.getTimestamp("expires_at"),row.getTimestamp("used_at"),row.getTimestamp("invalidated_at")), hash);
        if (links.isEmpty()) throw invalid();
        Reset link = links.get(0);
        if (link.used()!=null || link.invalidated()!=null || !link.email().equals(emails.get(0))) throw invalid();
        if (!link.expires().toInstant().isAfter(Instant.now())) throw new ApiFailure(410,"BAD_REQUEST","This reset link has expired.");
        db.update("update app.students set password_hash=? where id=?", passwords.encode(next), student);
        db.update("update app.password_resets set used_at=now() where token_hash=?", hash);
        db.update("update app.password_resets set invalidated_at=now() where student_id=? and used_at is null and invalidated_at is null", student);
        db.update("update app.email_verifications set invalidated_at=now() where student_id=? and used_at is null and invalidated_at is null", student);
        db.update("delete from app.sessions where student_id=?", student);
        return student;
    }

    private ApiFailure invalid() {
        return new ApiFailure(400,"BAD_REQUEST","This reset link is invalid or has already been used.");
    }
}
