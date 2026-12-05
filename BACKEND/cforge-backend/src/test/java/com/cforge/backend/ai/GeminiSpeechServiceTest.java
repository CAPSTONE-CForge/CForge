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
