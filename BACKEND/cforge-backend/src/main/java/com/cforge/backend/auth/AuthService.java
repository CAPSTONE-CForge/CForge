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
import java.util.Locale;
import java.util.UUID;

@Service
public class AuthService {
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final TokenService tokens;
    private final VerificationService verification;
    private final BCryptPasswordEncoder passwords = new BCryptPasswordEncoder(12);
    private final String dummyHash = passwords.encode(UUID.randomUUID().toString());

    public AuthService(JdbcTemplate db, ObjectMapper json, TokenService tokens, VerificationService verification) {
        this.db = db;
        this.json = json;
        this.tokens = tokens;
        this.verification = verification;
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
        String name = RequestValues.text(req, "displayName", 150).trim();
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
        record Account(ObjectNode student, String hash) {}
        var accounts = db.query("select * from app.students where email=?", (row, n) ->
                new Account(student(row), row.getString("password_hash")), email);
        boolean match = passwords.matches(password, accounts.isEmpty() ? dummyHash : accounts.get(0).hash());
        if (accounts.isEmpty() || !match || password.getBytes(StandardCharsets.UTF_8).length > 72) {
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
        ObjectNode result = json.createObjectNode().put("status", "verified");
        result.set("session", start(student));
        return result;
    }

    private ObjectNode start(ObjectNode student) {
        UUID studentId = UUID.fromString(student.path("id").asText());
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
        Integer count = db.queryForObject("select count(*) from app.sessions where id=? and student_id=? and expires_at>now()",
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

    @Transactional
    public void logout(String authorization) {
        var claims = require(authorization);
        db.update("delete from app.sessions where id=? and student_id=?", claims.sessionId(), claims.studentId());
    }
}
