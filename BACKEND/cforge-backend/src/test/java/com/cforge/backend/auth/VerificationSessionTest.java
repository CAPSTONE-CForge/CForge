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
    void verifiedLinkAuthenticatesNobody() {
        // B6-12: opening the link (for example on a phone) verifies the address only. No session is created or returned;
        // the registering browser continues with its own session.
        UUID owner = UUID.randomUUID();
        var input = json.createObjectNode().put("token", "test-token");
        when(verification.verify(input)).thenReturn(owner);
        doReturn(json.createObjectNode().put("id", owner.toString()).put("emailVerified", true))
                .when(auth).loadStudent(owner);

        var result = auth.verifyEmail(input);

        assertEquals("verified", result.path("status").asText());
        assertTrue(result.path("session").isMissingNode());
        assertEquals(1, result.size());
        verify(db, never()).update(eq("insert into app.sessions(id, student_id, expires_at) values (?,?,?)"),
                any(UUID.class), any(UUID.class), any(Timestamp.class));
        verifyNoInteractions(tokens);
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
    void passwordResetInTheAskingBrowserSignsTheStudentInWithANewSession() {
        UUID owner = UUID.randomUUID();
        var input = json.createObjectNode().put("token", "reset-token").put("newPassword", "newpass123");
        when(resets.reset(input)).thenReturn(new PasswordResetService.Outcome(owner, true));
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

    @Test
    void passwordResetOnAnotherDeviceSignsNobodyIn() {
        // Like B6-12: the phone the email was read on changes the password but gets no session; the computer that asked
        // for the reset notices through A13 and asks for the new password.
        UUID owner = UUID.randomUUID();
        var input = json.createObjectNode().put("token", "reset-token").put("newPassword", "newpass123");
        when(resets.reset(input)).thenReturn(new PasswordResetService.Outcome(owner, false));

        var result = auth.resetPassword(input);

        assertEquals("ok", result.path("status").asText());
        assertTrue(result.path("session").isMissingNode());
        verify(db, never()).update(eq("insert into app.sessions(id, student_id, expires_at) values (?,?,?)"),
                any(UUID.class), any(UUID.class), any(Timestamp.class));
        verifyNoInteractions(tokens);
    }

    @Test
    void onlyTheRequestIdOfTheAskingBrowserMatches() {
        String id = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";
        String stored = VerificationService.digest(id);
        assertTrue(PasswordResetService.sameBrowser(id, stored));
        assertFalse(PasswordResetService.sameBrowser("ZbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde", stored));
        assertFalse(PasswordResetService.sameBrowser(null, stored));
        assertFalse(PasswordResetService.sameBrowser(id, null)); // a link sent before request ids existed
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
