package com.cforge.backend.auth;

import com.cforge.backend.api.ApiFailure;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.transaction.PlatformTransactionManager;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Forgot-password hand-off (A9, A13): the request id, and what polling with it reveals. */
class PasswordResetServiceTest {
    private final ObjectMapper json = new ObjectMapper();
    private final JdbcTemplate db = mock(JdbcTemplate.class);
    private final VerificationService mail = mock(VerificationService.class);
    private final PasswordResetService resets = new PasswordResetService(db, json, mail, mock(PlatformTransactionManager.class));
    private static final String ID = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";

    @Test
    void anUnknownEmailGetsARequestIdTooAndNothingIsStoredOrSent() {
        // the mocked database knows no account: the answer looks exactly like the one for a real account
        var result = resets.forgot(json.createObjectNode().put("email", "Nobody@Example.com"));
        assertTrue(result.path("requestId").asText().matches("^[A-Za-z0-9_-]{43}$"));
        assertEquals(1, result.size());
        verify(db, never()).update(startsWith("insert into app.password_resets"), any(Object[].class));
        verifyNoInteractions(mail);
    }

    @Test
    void eachRequestGetsItsOwnId() {
        var a = resets.forgot(json.createObjectNode().put("email", "a@example.com")).path("requestId").asText();
        var b = resets.forgot(json.createObjectNode().put("email", "a@example.com")).path("requestId").asText();
        assertNotEquals(a, b);
    }

    @Test
    void aKnownEmailStoresOnlyTheHashOfTheRequestId() {
        var student = java.util.UUID.randomUUID();
        when(db.query(startsWith("select id from app.students"), any(RowMapper.class), eq("ana@example.com")))
                .thenReturn(java.util.List.of(student));
        var requestId = resets.forgot(json.createObjectNode().put("email", "ana@example.com")).path("requestId").asText();
        verify(db).update(startsWith("insert into app.password_resets(token_hash,student_id,email,expires_at,request_hash)"),
                anyString(), eq(student), eq("ana@example.com"), eq(VerificationService.digest(requestId)));
        verify(mail).sendResetEmail(eq("ana@example.com"), anyString());
    }

    @Test
    void statusIsResetOnlyWhenTheDatabaseSaysSo() {
        when(db.queryForObject(contains("from app.password_resets r"), eq(Boolean.class), eq(VerificationService.digest(ID))))
                .thenReturn(true, false);
        assertEquals("reset", resets.status(json.createObjectNode().put("requestId", ID)).path("status").asText());
        assertEquals("pending", resets.status(json.createObjectNode().put("requestId", ID)).path("status").asText());
    }

    @Test
    void aMalformedRequestIdIsRefused() {
        assertEquals(400, assertThrows(ApiFailure.class, () -> resets.status(json.createObjectNode().put("requestId", "short"))).status());
        assertEquals(400, assertThrows(ApiFailure.class, () -> resets.status(json.createObjectNode())).status());
        verifyNoInteractions(db);
    }
}
