package com.cforge.backend.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.Optional;
import java.util.concurrent.TimeUnit;

@Component
public class GeminiClient {
    private static final Logger log = LoggerFactory.getLogger(GeminiClient.class);
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3))
            .followRedirects(HttpClient.Redirect.NEVER).build();
    private final boolean enabled;
    private final String key;
    private final URI endpoint;
    private final String model;

    public GeminiClient(ObjectMapper json,
                        @Value("${cforge.ai.enabled:false}") boolean enabled,
                        @Value("${cforge.ai.key:}") String key,
                        @Value("${cforge.ai.model:gemini-3.1-flash-lite}") String model) {
        this.json = json;
        this.key = key.trim();
        this.model = model;
        this.enabled = enabled && !this.key.isBlank();
        if (!model.matches("gemini-[a-z0-9.-]{1,80}")) {
            throw new IllegalArgumentException("Configure a valid Gemini model ID.");
        }
        endpoint = URI.create("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent");
        log.info("Gemini tutor configured: enabled={}, model={}", this.enabled, model);
        if (enabled && !this.enabled) log.warn("Gemini key missing; using rule-based tutor.");
    }

    public boolean enabled() { return enabled; }

    public String model() { return model; }

    Optional<String> generate(String instruction, String context) {
        if (!enabled) return Optional.empty();
        try {
            var body = json.createObjectNode();
            body.putObject("systemInstruction").putArray("parts").addObject().put("text", instruction);
            body.putArray("contents").addObject().put("role", "user").putArray("parts").addObject().put("text", context);
            body.putObject("generationConfig").put("temperature", 0.2).put("maxOutputTokens", 768);
            var request = HttpRequest.newBuilder(endpoint).timeout(Duration.ofSeconds(12))
                    .header("Content-Type", "application/json").header("x-goog-api-key", key)
                    .POST(HttpRequest.BodyPublishers.ofString(body.toString())).build();
            var pending = http.sendAsync(request, HttpResponse.BodyHandlers.ofString());
            HttpResponse<String> response;
            try {
                response = pending.get(12, TimeUnit.SECONDS);
            } catch (Exception e) {
                pending.cancel(true);
                throw e;
            }
            if (response.statusCode() != 200) {
                log.warn("Gemini tutor fallback: HTTP {}", response.statusCode());
                return Optional.empty();
            }
            JsonNode candidate = json.readTree(response.body()).path("candidates").path(0);
            if (!"STOP".equals(candidate.path("finishReason").asText())) return Optional.empty();
            StringBuilder text = new StringBuilder();
            for (JsonNode part : candidate.path("content").path("parts")) {
                if (!part.path("thought").asBoolean(false)) text.append(part.path("text").asText(""));
            }
            return Optional.of(text.toString().trim());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        } catch (Exception e) {
            log.warn("Gemini tutor fallback: {}", e.getClass().getSimpleName());
            return Optional.empty();
        }
    }
}
