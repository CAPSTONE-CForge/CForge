package com.cforge.backend.auth;

import com.cforge.backend.api.ApiFailure;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

@Component
public class TokenService {
    private static final Base64.Encoder ENCODER = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder DECODER = Base64.getUrlDecoder();
    private final ObjectMapper json;
    private final byte[] secret;

    public TokenService(ObjectMapper json, @Value("${cforge.jwt-secret}") String secret) {
        this.json = json;
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
        if (this.secret.length < 32 || secret.startsWith("REPLACE_")) {
            throw new IllegalArgumentException("Configure a random JWT secret of at least 32 bytes.");
        }
    }

    private byte[] signature(String data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret, "HmacSHA256"));
        return mac.doFinal(data.getBytes(StandardCharsets.US_ASCII));
    }

    public String issue(UUID student, UUID session, Instant expiry) {
        try {
            String header = ENCODER.encodeToString("{\"alg\":\"HS256\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));
            String payload = ENCODER.encodeToString(json.writeValueAsBytes(json.createObjectNode()
                    .put("iss", "cforge").put("sub", student.toString()).put("jti", session.toString())
                    .put("exp", expiry.getEpochSecond())));
            String data = header + "." + payload;
            return data + "." + ENCODER.encodeToString(signature(data));
        } catch (Exception e) {
            throw new IllegalStateException("Cannot issue token", e);
        }
    }

    public record Claims(UUID studentId, UUID sessionId) {}

    public Claims verify(String authorization) {
        try {
            if (authorization == null || !authorization.startsWith("Bearer ") || authorization.length() > 4096) {
                throw ApiFailure.unauthorized();
            }
            String[] parts = authorization.substring(7).split("\\.", -1);
            if (parts.length != 3 || !MessageDigest.isEqual(signature(parts[0] + "." + parts[1]), DECODER.decode(parts[2]))) {
                throw ApiFailure.unauthorized();
            }
            JsonNode header = json.readTree(DECODER.decode(parts[0]));
            JsonNode payload = json.readTree(DECODER.decode(parts[1]));
            if (!"HS256".equals(header.path("alg").asText()) || !"cforge".equals(payload.path("iss").asText())
                    || !payload.path("exp").isIntegralNumber() || payload.path("exp").asLong() <= Instant.now().getEpochSecond()) {
                throw ApiFailure.unauthorized();
            }
            return new Claims(UUID.fromString(payload.path("sub").asText()), UUID.fromString(payload.path("jti").asText()));
        } catch (Exception e) {
            throw ApiFailure.unauthorized();
        }
    }
}
