package com.cforge.backend.ai;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Explicitly opt-in provider smoke checks. No Spring context, student data or database writes.
 * At most one generation request per test. Standard Maven builds skip this class.
 * Neither credentials, raw responses nor audio contents are printed.
 */
@EnabledIfEnvironmentVariable(named = "CFORGE_LIVE_SMOKE", matches = "true")
class GeminiProviderSmokeTest {
    private static String setting(String name, String fallback) throws Exception {
        String value = System.getenv(name);
        if (value != null && !value.isBlank()) return value.trim();
        Properties local = new Properties();
        if (Files.exists(Path.of(".env"))) {
            try (Reader reader = Files.newBufferedReader(Path.of(".env"), StandardCharsets.UTF_8)) {
                local.load(reader);
            }
        }
        return local.getProperty(name, fallback).trim();
    }

    @Test void tutorProviderResponds() throws Exception {
        String key = setting("GEMINI_API_KEY", "");
        String model = setting("GEMINI_MODEL", "gemini-3.1-flash-lite");
        assertFalse(key.isBlank(), "Configure GEMINI_API_KEY locally.");
        ObjectMapper json = new ObjectMapper();
        GeminiClient client = new GeminiClient(json, true, key, model);
        String context = "Curated guidance: Inspect how a function receives a copy of an argument. Explain the concept without giving a solution.";
        var reply = client.generate(AiTutorService.instruction(), context);
        assertTrue(reply.isPresent() && !reply.get().isBlank(),
                "Tutor provider did not return usable text. Check model, key, quota and sanitized HTTP status in logs.");
        assertNull(AiTutorService.rejection(reply.get(), false, context),
                "Provider responded, but the tutor filter rejected its guidance. Rule-based fallback is required.");
    }

    @Test void speechProviderReturnsWav() throws Exception {
        String key = setting("CFORGE_TTS_API_KEY", "");
        String model = setting("CFORGE_TTS_MODEL", "gemini-3.8-flash-lite-tts");
        assertFalse(key.isBlank(), "Configure CFORGE_TTS_API_KEY locally.");
        GeminiSpeechService speech = new GeminiSpeechService(new ObjectMapper(), true, key, model);
        byte[] wav = speech.speak(UUID.randomUUID(), "The function receives a copy of the argument.", 1.0);
        assertTrue(wav.length > 44, "Expected nonempty speech audio.");
        assertEquals("RIFF", new String(wav, 0, 4, StandardCharsets.US_ASCII));
        assertEquals("WAVE", new String(wav, 8, 4, StandardCharsets.US_ASCII));
    }
}
