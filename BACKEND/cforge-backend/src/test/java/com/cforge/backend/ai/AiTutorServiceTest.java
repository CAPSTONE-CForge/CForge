package com.cforge.backend.ai;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AiTutorServiceTest {
    private final ObjectMapper json = new ObjectMapper();
    private final GeminiClient gemini = mock(GeminiClient.class);
    private final AiTutorService tutor = new AiTutorService(gemini, json);

    @Test void disabledUsesRulesWithoutProvider() {
        var rules = json.createObjectNode().put("text", "Read the original guidance.");
        var result = tutor.enrich(rules, json.getNodeFactory().textNode("Curated context"), false);
        assertEquals("rules", result.path("source").asText());
        assertTrue(result.path("simulated").asBoolean());
        verify(gemini, never()).generate(anyString(), anyString());
    }

    @Test void acceptsPlainProseAndLabelsAI() {
        when(gemini.enabled()).thenReturn(true);
        when(gemini.generate(anyString(), anyString())).thenReturn(Optional.of("Inspect the original memory location before moving on."));
        var result = tutor.enrich(json.createObjectNode().put("text", "Rules"), json.getNodeFactory().textNode("Curated context"), false);
        assertEquals("ai", result.path("source").asText());
        assertFalse(result.path("simulated").asBoolean());
    }

    @Test void unsafeOrUnavailableResponseFallsBack() {
        when(gemini.enabled()).thenReturn(true);
        var rules = json.createObjectNode().put("text", "Look at the original value.").put("level", 1);
        var context = json.getNodeFactory().textNode("Curated context");
        when(gemini.generate(anyString(), anyString())).thenReturn(Optional.of("Use x = 5;"), Optional.empty());
        assertEquals("rules", tutor.enrich(rules, context, true).path("source").asText());
        assertEquals("Look at the original value.", tutor.enrich(rules, context, true).path("text").asText());
        assertFalse(AiTutorService.acceptable("The answer is 42."));
        assertFalse(AiTutorService.acceptable("Use printf(\"hello\");"));
        assertTrue(AiTutorService.acceptable("Look closely at line 12. What changes in memory?"));
    }

    @Test void levelThreeRequiresQuestion() {
        when(gemini.enabled()).thenReturn(true);
        when(gemini.generate(anyString(), anyString())).thenReturn(Optional.of("Inspect the stack before continuing."));
        var result = tutor.enrich(json.createObjectNode().put("level", 3).put("text", "What changed?"),
                json.getNodeFactory().textNode("Curated context"), true);
        assertEquals("rules", result.path("source").asText());
    }
}
