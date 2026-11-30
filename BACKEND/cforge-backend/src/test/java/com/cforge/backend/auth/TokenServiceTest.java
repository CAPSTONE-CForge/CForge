package com.cforge.backend.auth;

import com.cforge.backend.api.ApiFailure;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class TokenServiceTest {
    private final TokenService tokens = new TokenService(new ObjectMapper(), "0123456789abcdef0123456789abcdef");

    @Test
    void validTokenRoundTrips() {
        UUID student = UUID.randomUUID(), session = UUID.randomUUID();
        String token = tokens.issue(student, session, Instant.now().plusSeconds(60));
        assertEquals(new TokenService.Claims(student, session), tokens.verify("Bearer " + token));
    }

    @Test
    void expiredTokenIsRejected() {
        String token = tokens.issue(UUID.randomUUID(), UUID.randomUUID(), Instant.now().minusSeconds(5));
        assertThrows(ApiFailure.class, () -> tokens.verify("Bearer " + token));
    }

    @Test
    void invalidSignatureIsRejected() {
        String token = tokens.issue(UUID.randomUUID(), UUID.randomUUID(), Instant.now().plusSeconds(60));
        String[] pieces = token.split("\\.");
        String tampered = pieces[0] + "." + pieces[1] + "." + "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
        assertThrows(ApiFailure.class, () -> tokens.verify("Bearer " + tampered));
    }
}
