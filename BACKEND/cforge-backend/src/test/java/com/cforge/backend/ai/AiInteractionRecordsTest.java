package com.cforge.backend.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** FR-AI-11 / FR-AI-08 (with the rule-based fallback): one record per hint or tutor request, whatever happened. Mocks only, no database. */
class AiInteractionRecordsTest {
    private final ObjectMapper json = new ObjectMapper();
    private final GeminiClient gemini = mock(GeminiClient.class);
    private final AiInteractionLog log = mock(AiInteractionLog.class);
    private final AiTutorService tutor = new AiTutorService(gemini, json, log);
    private final UUID student = UUID.randomUUID();
    private final UUID event = UUID.randomUUID();
    private final AiTutorService.Request hint = new AiTutorService.Request(student, event, "hint", null, "1.1-E1", "easy", "initial-207-hard-selected-1");

    private JsonNode rules(int level) {
        return json.createObjectNode().put("text", "Look at the original value.").put("level", level);
    }

    private JsonNode context(String text) {
        return json.getNodeFactory().textNode(text);
    }

    private AiInteractionLog.Interaction recorded() {
        var captor = ArgumentCaptor.forClass(AiInteractionLog.Interaction.class);
        verify(log).record(captor.capture());
        return captor.getValue();
    }

    @Test void disabledServiceIsRecordedAsNotCalled() {
        var shown = tutor.enrich(rules(1), context("Curated context"), true, hint);
        var r = recorded();
        assertEquals("rules", shown.path("source").asText());
        assertEquals(new AiInteractionLog.Interaction(student, event, "hint", null, "1.1-E1", "easy", 1, false, null, "not_called", "disabled", true, "initial-207-hard-selected-1"), r);
        verify(gemini, never()).generate(anyString(), anyString());
    }

    @Test void hardActivitiesNeverCallTheAiServiceAndKeepThePredefinedHint() {
        when(gemini.enabled()).thenReturn(true);
        when(gemini.generate(anyString(), anyString())).thenReturn(Optional.of("Check what the function receives."));
        var hard = new AiTutorService.Request(student, event, "hint", null, "1.1-H2", "hard", "initial-207-hard-selected-1");
        var shown = tutor.enrich(rules(1), context("Curated context"), true, hard);
        assertEquals("rules", shown.path("source").asText());
        assertEquals("Look at the original value.", shown.path("text").asText());
        assertEquals(new AiInteractionLog.Interaction(student, event, "hint", null, "1.1-H2", "hard", 1, false, null, "not_called", "hard_activity", true, "initial-207-hard-selected-1"), recorded());
        verify(gemini, never()).generate(anyString(), anyString());
    }

    @Test void missingOrOverlongContextIsNotSent() {
        when(gemini.enabled()).thenReturn(true);
        tutor.enrich(rules(1), context(""), true, hint);
        tutor.enrich(rules(1), context("x".repeat(1801)), true, hint);
        var captor = ArgumentCaptor.forClass(AiInteractionLog.Interaction.class);
        verify(log, times(2)).record(captor.capture());
        assertEquals("no_context", captor.getAllValues().get(0).reason());
        assertEquals("context_too_long", captor.getAllValues().get(1).reason());
        verify(gemini, never()).generate(anyString(), anyString());
    }

    @Test void acceptedResponseIsRecordedWithTheModelAndBothTexts() {
        when(gemini.enabled()).thenReturn(true);
        when(gemini.model()).thenReturn("test-model");
        when(gemini.generate(anyString(), eq("Curated context"))).thenReturn(Optional.of("Check what the function receives."));
        var shown = tutor.enrich(rules(2), context("Curated context"), true, hint);
        var r = recorded();
        assertEquals("ai", shown.path("source").asText());
        assertEquals("Check what the function receives.", shown.path("text").asText());
        assertEquals(new AiInteractionLog.Interaction(student, event, "hint", null, "1.1-E1", "easy", 2, true, "test-model",
                "accepted", null, false, "initial-207-hard-selected-1"), r);
    }

    @Test void rejectedResponseIsKeptForAuditButTheRulesAreShown() {
        when(gemini.enabled()).thenReturn(true);
        when(gemini.generate(anyString(), anyString())).thenReturn(Optional.of("Use x = 5; in the loop."));
        var shown = tutor.enrich(rules(1), context("Curated context"), true, hint);
        var r = recorded();
        assertEquals("Look at the original value.", shown.path("text").asText());
        assertEquals("rules", shown.path("source").asText());
        assertEquals("rejected", r.outcome());
        assertEquals("code", r.reason());
        assertTrue(r.fallback());
        // D28: neither the curated text nor the AI response is kept
        assertFalse(r.toString().contains("x = 5"));
        assertFalse(r.toString().contains("Curated context"));
    }

    @Test void noAnswerFromTheProviderIsRecordedAsUnavailable() {
        when(gemini.enabled()).thenReturn(true);
        when(gemini.generate(anyString(), anyString())).thenReturn(Optional.empty());
        tutor.enrich(rules(3), context("Curated context"), true, hint);
        var r = recorded();
        assertEquals("unavailable", r.outcome());
        assertTrue(r.providerCalled());
        assertTrue(r.fallback());
    }

    @Test void aTutorQuestionHasNoLevelAndIsMarkedSimulatedWhenRulesAreShown() {
        var ask = new AiTutorService.Request(student, event, "ask", "revisit", "1.1-E1", "easy", "initial-207-hard-selected-1");
        var shown = tutor.enrich(json.createObjectNode().put("text", "Read the guidance."), context("Curated context"), false, ask);
        var r = recorded();
        assertTrue(shown.path("simulated").asBoolean());
        assertEquals("ask", r.kind());
        assertEquals("revisit", r.question());
        assertNull(r.level());
    }

    @Test void theDailyLimitStopsProviderCallsAndIsRecorded() {
        when(gemini.enabled()).thenReturn(true);
        when(gemini.generate(anyString(), anyString())).thenReturn(Optional.of("Check what the function receives."));
        for (int i = 0; i < 200; i++) tutor.enrich(rules(1), context("Curated context"), true, null);
        tutor.enrich(rules(1), context("Curated context"), true, hint);
        var r = recorded();
        assertEquals("not_called", r.outcome());
        assertEquals("daily_limit", r.reason());
        verify(gemini, times(200)).generate(anyString(), anyString());
    }

    @Test void theLogStoresRowsOnlyWhenTheTableExistsAndNeverFailsTheRequest() {
        JdbcTemplate db = mock(JdbcTemplate.class);
        var i = new AiInteractionLog.Interaction(student, event, "hint", null, "1.1-E1", "easy", 1, false, null, "not_called", "disabled", true, "initial-207-hard-selected-1");

        when(db.queryForObject(anyString(), eq(Boolean.class))).thenReturn(false);
        new AiInteractionLog(db).record(i);
        verify(db, never()).update(anyString(), any(Object[].class));

        JdbcTemplate ready = mock(JdbcTemplate.class);
        when(ready.queryForObject(anyString(), eq(Boolean.class))).thenReturn(true);
        new AiInteractionLog(ready).record(i);
        verify(ready).update(startsWith("insert into app.ai_interactions"), any(Object[].class));

        JdbcTemplate failing = mock(JdbcTemplate.class);
        when(failing.queryForObject(anyString(), eq(Boolean.class))).thenReturn(true);
        when(failing.update(anyString(), any(Object[].class))).thenThrow(new RuntimeException("down"));
        assertDoesNotThrow(() -> new AiInteractionLog(failing).record(i));

        JdbcTemplate unreachable = mock(JdbcTemplate.class);
        when(unreachable.queryForObject(anyString(), eq(Boolean.class))).thenThrow(new RuntimeException("down"));
        assertDoesNotThrow(() -> new AiInteractionLog(unreachable).record(i));
        verify(unreachable, never()).update(anyString(), any(Object[].class));
    }
}
