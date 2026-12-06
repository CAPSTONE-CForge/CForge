package com.cforge.backend.auth;

import com.cforge.backend.api.ApiFailure;
import com.cforge.backend.api.RequestValues;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

@Service
public class AuthService {
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final TokenService tokens;
    private final VerificationService verification;
    private final PasswordResetService passwordResets;
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(12);
    private final String dummyHash = passwords.encode(UUID.randomUUID().toString());

    public AuthService(JdbcTemplate db, ObjectMapper json, TokenService tokens, VerificationService verification,
                       PasswordResetService passwordResets) {
        this.db = db;
        this.json = json;
        this.tokens = tokens;
        this.verification = verification;
        this.passwordResets = passwordResets;
    }

    private ObjectNode student(ResultSet row) throws SQLException {
        ObjectNode student = json.createObjectNode()
                .put("id", row.getString("id")).put("displayName", row.getString("display_name"))
                .put("email", row.getString("email")).put("createdAt", row.getTimestamp("created_at").toInstant().toString())
                .put("emailVerified", row.getBoolean("email_verified"));
        try {
            student.set("demo", row.getString("demo") == null ? json.nullNode() : json.readTree(row.getString("demo")));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
        return student;
    }

    private String email(JsonNode req) {
        return VerificationService.normalizeEmail(req);
    }

    @Transactional
    public ObjectNode register(JsonNode req) {
        String email = email(req);
        String name = RequestValues.text(req, "displayName", 60).trim();
        String password = RequestValues.text(req, "password", 72);
        if (name.isEmpty() || !email.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")
                || password.length() < 8 || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw ApiFailure.validation("Enter a name, valid email and password of at least 8 characters (maximum 72 UTF-8 bytes).");
        }
        JsonNode demo = req.path("demo");
        if (!demo.isMissingNode() && !demo.isNull()
                && (!demo.isObject() || !List.of("A","B","C","D","E").contains(demo.path("scenario").asText())
                || !demo.path("title").isTextual() || demo.path("title").asText().length() > 200)) {
            throw ApiFailure.validation("Invalid demo scenario.");
        }
        UUID id = UUID.randomUUID();
        try {
            db.update("insert into app.students(id, display_name, email, password_hash, demo) values (?,?,?,?,cast(? as jsonb))",
                    id, name, email, passwords.encode(password), demo.isMissingNode() ? null : demo.toString());
        } catch (DuplicateKeyException e) {
            throw new ApiFailure(409, "CONFLICT", "An account with this email already exists.");
        }
        verification.issueInitial(id, email);
        ObjectNode result = json.createObjectNode().put("status", "pending_verification").put("email", email);
        result.set("session", start(loadStudent(id)));
        return result;
    }

    @Transactional
    public ObjectNode login(JsonNode req) {
        String email = email(req);
        String password = RequestValues.text(req, "password", 72);
        record Account(ObjectNode student, String hash, boolean disabled) {}
        var accounts = db.query("select * from app.students where email=? for update", (row, n) ->
                new Account(student(row), row.getString("password_hash"), row.getTimestamp("disabled_at") != null), email);
        boolean match = password.getBytes(StandardCharsets.UTF_8).length <= 72 && passwords.matches(password, accounts.isEmpty() ? dummyHash : accounts.get(0).hash());
        if (accounts.isEmpty() || accounts.get(0).disabled() || !match || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ApiFailure(401, "UNAUTHORIZED", "The email or password is not correct.");
        }
        return start(accounts.get(0).student());
    }

    // A6: token consumption, verification and creation of the normal login session
    // share one database transaction. Any failure rolls back all three.
    @Transactional
    public ObjectNode verifyEmail(JsonNode input) {
        UUID studentId = verification.verify(input);
        ObjectNode student = loadStudent(studentId);
        if (!student.path("emailVerified").asBoolean()) {
            throw new IllegalStateException("Verified account expected.");
        }
        // Opening the emailed link authenticates nobody: it only marks the address verified. The browser that registered
        // keeps its own (pending) session, notices the change through /auth/verification-status and continues with that
        // same session. Any other browser or device must sign in itself (Phase 6, PHASE6_BUG_FIXES.md B6-12).
        return json.createObjectNode().put("status", "verified");
    }

    // A10: the new password, the end of every older session and the new session for this browser share one
    // database transaction, so the student is signed in only if the reset itself succeeded.
    @Transactional
    public ObjectNode resetPassword(JsonNode input) {
        UUID studentId = passwordResets.reset(input);
        ObjectNode result = json.createObjectNode().put("status", "ok");
        result.set("session", start(loadStudent(studentId)));
        return result;
    }

    private ObjectNode start(ObjectNode student) {
        UUID studentId = UUID.fromString(student.path("id").asText());
        Boolean enabled = db.queryForObject(
                "select disabled_at is null from app.students where id=? for update", Boolean.class, studentId);
        if (!Boolean.TRUE.equals(enabled)) {
            throw new ApiFailure(403, "FORBIDDEN", "This account is disabled.");
        }
        UUID session = UUID.randomUUID();
        Instant expiresAt = Instant.now().plus(12, ChronoUnit.HOURS).truncatedTo(ChronoUnit.SECONDS);
        db.update("delete from app.sessions where student_id=? and expires_at <= now()", studentId);
        db.update("insert into app.sessions(id, student_id, expires_at) values (?,?,?)",
                session, studentId, Timestamp.from(expiresAt));
        ObjectNode result = json.createObjectNode().put("token", tokens.issue(studentId, session, expiresAt))
                .put("expiresAt", expiresAt.toString());
        result.set("student", student);
        return result;
    }

    public TokenService.Claims require(String authorization) {
        var claims = tokens.verify(authorization);
        Integer count = db.queryForObject("""
                select count(*) from app.sessions s join app.students st on st.id=s.student_id
                where s.id=? and s.student_id=? and s.expires_at>now() and st.disabled_at is null
                """,
                Integer.class, claims.sessionId(), claims.studentId());
        if (count == null || count != 1) {
            throw ApiFailure.unauthorized();
        }
        return claims;
    }

    public TokenService.Claims requireVerified(String authorization) {
        var claims = require(authorization);
        if (!loadStudent(claims.studentId()).path("emailVerified").asBoolean()) {
            throw new ApiFailure(403, "EMAIL_NOT_VERIFIED", "Verify your email address before continuing.");
        }
        return claims;
    }

    public ObjectNode loadStudent(UUID id) {
        var students = db.query("select id, display_name, email, created_at, demo, email_verified from app.students where id=?",
                (row, n) -> student(row), id);
        if (students.isEmpty()) {
            throw ApiFailure.unauthorized();
        }
        return students.get(0);
    }

    static String newPassword(JsonNode req) {
        String value = RequestValues.text(req, "newPassword", 72);
        if (value.length() < 8 || value.getBytes(StandardCharsets.UTF_8).length > 72)
            throw ApiFailure.validation("Use at least 8 characters (maximum 72 UTF-8 bytes).");
        return value;
    }

    @Transactional
    public ObjectNode updateName(String authorization, JsonNode req) {
        var claims = requireVerified(authorization);
        String name = RequestValues.text(req, "displayName", 120).trim();
        if (name.isEmpty() || name.length() > 60) throw ApiFailure.validation("Use a name of 1 to 60 characters.");
        db.update("update app.students set display_name=? where id=?", name, claims.studentId());
        return loadStudent(claims.studentId());
    }

    @Transactional
    public void changePassword(String authorization, JsonNode req) {
        var claims = requireVerified(authorization);
        String next = newPassword(req);
        String current = RequestValues.text(req, "currentPassword", 72);
        String hash = db.queryForObject("select password_hash from app.students where id=? for update", String.class, claims.studentId());
        // A password reset could have revoked the session while the row lock was pending.
        requireVerified(authorization);
        if (current.getBytes(StandardCharsets.UTF_8).length > 72 || !passwords.matches(current, hash))
            throw new ApiFailure(422, "WRONG_PASSWORD", "Your current password is incorrect.");
        db.update("update app.students set password_hash=? where id=?", passwords.encode(next), claims.studentId());
        db.update("delete from app.sessions where student_id=? and id<>?", claims.studentId(), claims.sessionId());
        db.update("update app.password_resets set invalidated_at=now() where student_id=? and used_at is null and invalidated_at is null", claims.studentId());
    }

    @Transactional
    public void logout(String authorization) {
        var claims = require(authorization);
        db.update("delete from app.sessions where id=? and student_id=?", claims.sessionId(), claims.studentId());
    }
}
