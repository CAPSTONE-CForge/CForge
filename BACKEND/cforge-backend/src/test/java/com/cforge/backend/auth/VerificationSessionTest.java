package com.cforge.backend.auth;

import com.cforge.backend.api.ApiFailure;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class VerificationSessionTest {
    private final ObjectMapper json = new ObjectMapper();
    private final JdbcTemplate db = mock(JdbcTemplate.class);
    private final TokenService tokens = mock(TokenService.class);
    private final VerificationService verification = mock(VerificationService.class);
    private final PasswordResetService resets = mock(PasswordResetService.class);
    private final AuthService auth = spy(new AuthService(db, json, tokens, verification, resets));

    @Test
    void verifiedLinkReturnsNormalSessionForTokenOwner() {
        UUID owner = UUID.randomUUID();
        var input = json.createObjectNode().put("token", "test-token");
        when(verification.verify(input)).thenReturn(owner);
        doReturn(json.createObjectNode().put("id", owner.toString()).put("emailVerified", true))
                .when(auth).loadStudent(owner);
        when(tokens.issue(eq(owner), any(UUID.class), any(Instant.class))).thenReturn("issued-jwt");

        var result = auth.verifyEmail(input);

        assertEquals("verified", result.path("status").asText());
        assertEquals("issued-jwt", result.path("session").path("token").asText());
        assertTrue(result.path("session").path("student").path("emailVerified").asBoolean());
        assertEquals(owner.toString(), result.path("session").path("student").path("id").asText());
        assertTrue(Instant.parse(result.path("session").path("expiresAt").asText()).isAfter(Instant.now()));
        verify(db).update(eq("insert into app.sessions(id, student_id, expires_at) values (?,?,?)"),
                any(UUID.class), eq(owner), any(Timestamp.class));
        verify(tokens).issue(eq(owner), any(UUID.class), any(Instant.class));
    }

    @ParameterizedTest
    @ValueSource(ints = {400, 409, 410})
    void rejectedLinkNeverIssuesSession(int status) {
        var input = json.createObjectNode().put("token", "rejected-token");
        when(verification.verify(input)).thenThrow(new ApiFailure(status, "BAD_REQUEST", "Rejected"));
        assertEquals(status, assertThrows(ApiFailure.class, () -> auth.verifyEmail(input)).status());
        verifyNoInteractions(tokens, db);
    }

    @Test
    void passwordResetSignsTheStudentInWithANewSession() {
        UUID owner = UUID.randomUUID();
        var input = json.createObjectNode().put("token", "reset-token").put("newPassword", "newpass123");
        when(resets.reset(input)).thenReturn(owner);
        doReturn(json.createObjectNode().put("id", owner.toString()).put("emailVerified", true))
                .when(auth).loadStudent(owner);
        when(tokens.issue(eq(owner), any(UUID.class), any(Instant.class))).thenReturn("issued-jwt");

        var result = auth.resetPassword(input);

        assertEquals("ok", result.path("status").asText());
        assertEquals("issued-jwt", result.path("session").path("token").asText());
        assertEquals(owner.toString(), result.path("session").path("student").path("id").asText());
        verify(db).update(eq("insert into app.sessions(id, student_id, expires_at) values (?,?,?)"),
                any(UUID.class), eq(owner), any(Timestamp.class));
    }

    @ParameterizedTest
    @ValueSource(ints = {400, 410})
    void rejectedResetLinkNeverIssuesSession(int status) {
        var input = json.createObjectNode().put("token", "rejected-token").put("newPassword", "newpass123");
        when(resets.reset(input)).thenThrow(new ApiFailure(status, "BAD_REQUEST", "Rejected"));
        assertEquals(status, assertThrows(ApiFailure.class, () -> auth.resetPassword(input)).status());
        verifyNoInteractions(tokens, db);
    }
}
