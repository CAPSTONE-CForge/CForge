package com.cforge.backend.auth;

import jakarta.mail.AuthenticationFailedException;
import org.junit.jupiter.api.Test;
import org.springframework.mail.MailAuthenticationException;

import static org.junit.jupiter.api.Assertions.*;

class VerificationMailDiagnosticsTest {
    @Test
    void reportsTypeAndStatusWithoutSensitiveMessage() {
        var cause = new AuthenticationFailedException("535 5.7.8 credentials rejected private@example.com secret-token");
        var failure = new MailAuthenticationException("private diagnostic", cause);
        String summary = VerificationService.mailFailureSummary(failure);
        assertTrue(summary.contains("AuthenticationFailedException"));
        assertTrue(summary.contains("535"));
        assertFalse(summary.contains("private@example.com"));
        assertFalse(summary.contains("secret-token"));
        assertFalse(summary.contains("private diagnostic"));
    }
}
