package com.cforge.backend.ai;

import com.cforge.backend.api.ApiFailure;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;

class GeminiSpeechServiceTest {
    @Test void pcmIsWrappedInValidWav() {
        byte[] wav = GeminiSpeechService.wav(new byte[] {1, 2, 3, 4});
        assertEquals(48, wav.length);
        assertEquals("RIFF", new String(wav, 0, 4, StandardCharsets.US_ASCII));
        assertEquals("WAVE", new String(wav, 8, 4, StandardCharsets.US_ASCII));
        var data = ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN);
        assertEquals(24000, data.getInt(24));
        assertEquals(4, data.getInt(40));
        assertArrayEquals(new byte[] {1, 2, 3, 4}, java.util.Arrays.copyOfRange(wav, 44, 48));
    }

    @Test void existingWavIsNotWrappedTwice() {
        byte[] original = GeminiSpeechService.wav(new byte[] {1, 2, 3, 4});
        assertArrayEquals(original, GeminiSpeechService.validateWav(original));
        byte[] malformed = original.clone();
        malformed[0] = 'X';
        assertThrows(ApiFailure.class, () -> GeminiSpeechService.validateWav(malformed));
        byte[] wrongRate = original.clone();
        ByteBuffer.wrap(wrongRate).order(ByteOrder.LITTLE_ENDIAN).putInt(24, 16000);
        assertThrows(ApiFailure.class, () -> GeminiSpeechService.validateWav(wrongRate));
    }

    @Test void modernTtsUsesLiteralTranscript() {
        var body = GeminiSpeechService.requestBody(new ObjectMapper(), "gemini-3.8-flash-lite-tts", "Read this.");
        assertEquals("Read this.", body.at("/contents/0/parts/0/text").asText());
        assertEquals("AUDIO", body.at("/generationConfig/responseModalities/0").asText());
        assertEquals("Kore", body.at("/generationConfig/speechConfig/voiceConfig/prebuiltVoiceConfig/voiceName").asText());
    }

    @Test void providerDiagnosticsNeverExposeRawMessage() {
        var json = new ObjectMapper();
        assertEquals("BILLING_OR_TIER", GeminiSpeechService.errorCategory(json, "{\"error\":{\"message\":\"Billing must be enabled\",\"status\":\"FAILED_PRECONDITION\"}}"));
        assertEquals("INVALID_ARGUMENT", GeminiSpeechService.errorCategory(json, "{\"error\":{\"message\":\"arbitrary private text\",\"status\":\"INVALID_ARGUMENT\"}}"));
        assertEquals("UNKNOWN", GeminiSpeechService.errorCategory(json, "not json"));
    }

    @Test void malformedPcmIsRefused() {
        assertThrows(ApiFailure.class, () -> GeminiSpeechService.wav(new byte[0]));
        assertThrows(ApiFailure.class, () -> GeminiSpeechService.wav(new byte[1]));
    }

    @Test void missingKeyDisablesProvider() {
        var svc = new GeminiSpeechService(new ObjectMapper(), true, "", "gemini-3.8-flash-lite-tts");
        assertFalse(svc.enabled());
        assertEquals(404, assertThrows(ApiFailure.class, () -> svc.speak(UUID.randomUUID(), "Hello.", 1)).status());
    }
}
