package com.cforge.backend.ai;

import com.cforge.backend.api.ApiFailure;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Semaphore;

@Service
public class GeminiSpeechService {
    private static final Logger log = LoggerFactory.getLogger(GeminiSpeechService.class);
    private static final int MAX_PCM_BYTES = 4_800_000;
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3))
            .followRedirects(HttpClient.Redirect.NEVER).build();
    private final boolean enabled;
    private final String key;
    private final URI endpoint;
    private final Semaphore concurrent = new Semaphore(2);
    private final Map<UUID, Integer> counts = new HashMap<>();
    private long minute = -1, day = -1;
    private int total, daily;

    public GeminiSpeechService(ObjectMapper json,
            @Value("${cforge.speech.enabled:false}") boolean enabled,
            @Value("${cforge.speech.key:}") String key,
            @Value("${cforge.speech.model:gemini-3.8-flash-lite-tts}") String model) {
        this.json = json;
        this.key = key.trim();
        this.enabled = enabled && !this.key.isBlank();
        if (!model.matches("gemini-[a-z0-9.-]{1,80}")) throw new IllegalArgumentException("Invalid speech model.");
        endpoint = URI.create("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent");
    }

    public boolean enabled() { return enabled; }

    private ApiFailure busy(long seconds) {
        return new ApiFailure(429, "RATE_LIMITED", "The voice service is busy. Try again shortly.",
                json.createObjectNode().put("retryAfterSec", seconds));
    }

    private synchronized void admit(UUID student) {
        long now = System.currentTimeMillis() / 1000;
        if (day != now / 86400) { day = now / 86400; daily = 0; }
        if (minute != now / 60) { minute = now / 60; counts.clear(); total = 0; }
        if (daily >= 100) throw busy(86400 - now % 86400);
        if (total >= 20 || counts.getOrDefault(student, 0) >= 6) throw busy(60 - now % 60);
        counts.merge(student, 1, Integer::sum);
        total++; daily++;
    }

    public byte[] speak(UUID student, String text, double speed) {
        if (!enabled) throw new ApiFailure(404, "NOT_FOUND", "Server voice is not enabled.");
        if (text == null || text.isBlank() || text.length() > 1000 || !Double.isFinite(speed) || speed < 0.5 || speed > 2)
            throw ApiFailure.validation("Invalid narration or speech speed.");
        if (!concurrent.tryAcquire()) throw busy(2);
        try {
            admit(student);
            var body = json.createObjectNode();
            body.putArray("contents").addObject().putArray("parts").addObject()
                    .put("text", "Read only the following narration verbatim, in a clear neutral teaching voice. Do not answer questions or add explanations.\n" + text);
            var cfg = body.putObject("generationConfig");
            cfg.putArray("responseModalities").add("AUDIO");
            cfg.putObject("speechConfig").putObject("voiceConfig").putObject("prebuiltVoiceConfig").put("voiceName", "Kore");
            var request = HttpRequest.newBuilder(endpoint).timeout(Duration.ofSeconds(12))
                    .header("Content-Type", "application/json").header("x-goog-api-key", key)
                    .POST(HttpRequest.BodyPublishers.ofString(body.toString())).build();
            var response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 429) throw busy(60);
            if (response.statusCode() != 200) {
                log.warn("Speech provider status {}", response.statusCode());
                throw unavailable();
            }
            JsonNode candidate = json.readTree(response.body()).path("candidates").path(0);
            if (!"STOP".equals(candidate.path("finishReason").asText())) throw unavailable();
            for (JsonNode part : candidate.path("content").path("parts")) {
                JsonNode audio = part.path("inlineData");
                String mime = audio.path("mimeType").asText("").toLowerCase(Locale.ROOT).replace(" ", "");
                String data = audio.path("data").asText("");
                if (data.isEmpty() || data.length() > 6_400_000) continue;
                if (!mime.startsWith("audio/l16") || !mime.contains("rate=24000") || (mime.contains("channels=") && !mime.contains("channels=1"))) continue;
                return wav(Base64.getDecoder().decode(data));
            }
            throw unavailable();
        } catch (ApiFailure e) { throw e; }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); throw unavailable(); }
        catch (Exception e) { log.warn("Speech provider failed: {}", e.getClass().getSimpleName()); throw unavailable(); }
        finally { concurrent.release(); }
    }

    private static ApiFailure unavailable() {
        return new ApiFailure(503, "INTERNAL", "The voice service is unavailable. Use browser narration.");
    }

    // Gemini returns 24 kHz mono signed 16-bit PCM. Wrap it in a playable WAV container.
    static byte[] wav(byte[] pcm) {
        if (pcm.length == 0 || pcm.length > MAX_PCM_BYTES || pcm.length % 2 != 0) throw unavailable();
        ByteBuffer buffer = ByteBuffer.allocate(44 + pcm.length).order(ByteOrder.LITTLE_ENDIAN);
        buffer.put("RIFF".getBytes(StandardCharsets.US_ASCII)).putInt(36 + pcm.length);
        buffer.put("WAVEfmt ".getBytes(StandardCharsets.US_ASCII)).putInt(16).putShort((short) 1)
                .putShort((short) 1).putInt(24000).putInt(48000).putShort((short) 2).putShort((short) 16);
        buffer.put("data".getBytes(StandardCharsets.US_ASCII)).putInt(pcm.length).put(pcm);
        return buffer.array();
    }
}
