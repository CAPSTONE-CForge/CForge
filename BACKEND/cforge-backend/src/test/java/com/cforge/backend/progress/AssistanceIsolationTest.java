package com.cforge.backend.progress;

import com.cforge.backend.ai.AiTutorService;
import com.cforge.backend.api.ApiFailure;
import com.cforge.backend.api.CForgeController;
import com.cforge.backend.auth.AuthService;
import com.cforge.backend.auth.PasswordResetService;
import com.cforge.backend.auth.TokenService;
import com.cforge.backend.auth.VerificationService;
import com.cforge.backend.formal.FormalAssessmentService;
import com.cforge.backend.grading.GradingClient;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * FR-AI-08 / FR-IV-03 / FR-FAM-08: the AI service is never reached when a hint or tutor question is refused, and each
 * allowed request is recorded against its assist event (FR-AI-11). FR-VIS-08 / FR-VO-08: the per-visit viewer and
 * playback counts on activity_left. Mocks only, no database.
 */
class AssistanceIsolationTest {
    private final ObjectMapper json = new ObjectMapper();
    private final JdbcTemplate db = mock(JdbcTemplate.class);
    private final GradingClient grading = mock(GradingClient.class);
    private final AiTutorService ai = mock(AiTutorService.class);
    private final LearningService service = new LearningService(db, json, grading, ai, mock(PlatformTransactionManager.class));
    private final UUID student = UUID.randomUUID();

    private ObjectNode hintRequest() {
        return json.createObjectNode().put("activityId", "1.1-H2").put("level", 1);
    }

    @Test void aRefusedHintOrQuestionNeverReachesTheAiService() {
        // the grading service refuses tutor help on verification, reinforcement checks and Hard activities
        when(grading.call(anyString(), any())).thenThrow(new ApiFailure(403, "FORBIDDEN", "Tutor questions are off during verification."));
        assertEquals(403, assertThrows(ApiFailure.class, () -> service.hint(student, hintRequest())).status());
        assertEquals(403, assertThrows(ApiFailure.class, () -> service.ask(student, hintRequest())).status());
        verify(ai, never()).admit(any());
        verify(ai, never()).enrich(any(), any(), anyBoolean(), any());
        verify(db, never()).update(startsWith("insert into app.progress_events"), any(Object[].class));
    }

    @Test void anAllowedHintIsRecordedAgainstItsAssistEvent() {
        ObjectNode graded = json.createObjectNode();
        graded.putObject("hint").put("text", "Look at the original value.").put("level", 1);
        graded.put("aiContext", "Curated context");
        graded.putObject("payload").put("kind", "hint").put("activityId", "1.1-E1").put("level", 1);
        when(grading.call(eq("/hint"), any())).thenReturn(graded);
        when(grading.call(eq("/versions"), any())).thenReturn(json.createObjectNode().put("release", "initial-207-hard-selected-1"));
        var result = service.hint(student, hintRequest());
        var captor = ArgumentCaptor.forClass(AiTutorService.Request.class);
        verify(ai).admit(student);
        verify(ai).enrich(any(), any(), eq(true), captor.capture());
        assertEquals(new AiTutorService.Request(student, UUID.fromString(result.path("event").path("id").asText()), "hint", null, "1.1-E1",
                "easy", "initial-207-hard-selected-1"), captor.getValue());
    }

    @Test void aRuleOnlyHardHintDoesNotUseTheAiRateLimit() {
        // Phase 6 B6-09: the Hard Task 1 hint is rule-based (empty AI context): recorded, never counted against the AI limit
        ObjectNode graded = json.createObjectNode();
        graded.putObject("hint").put("text", "Predefined Level 1 hint.").put("level", 1).put("source", "rules");
        graded.put("aiContext", "");
        graded.putObject("payload").put("kind", "hint").put("activityId", "1.1-H2").put("level", 1);
        when(grading.call(eq("/hint"), any())).thenReturn(graded);
        when(grading.call(eq("/versions"), any())).thenReturn(json.createObjectNode().put("release", "initial-207-hard-selected-1"));
        service.hint(student, hintRequest());
        verify(ai, never()).admit(any());
        verify(ai).enrich(any(), any(), eq(true), any());
    }

    @Test void difficultyComesFromTheActivityId() {
        assertEquals("easy", LearningService.difficulty("1.1-E1"));
        assertEquals("medium", LearningService.difficulty("2.8-M3"));
        assertEquals("hard", LearningService.difficulty("3.4-H5"));
        assertEquals("challenge", LearningService.difficulty("IC-12"));
        assertNull(LearningService.difficulty("something"));
        assertNull(LearningService.difficulty(null));
    }

    @Test void tutorAndAiEndpointsAreRefusedDuringAFormalSession() {
        AuthService auth = mock(AuthService.class);
        FormalAssessmentService formal = mock(FormalAssessmentService.class);
        LearningService learning = mock(LearningService.class);
        var controller = new CForgeController(auth, learning, mock(VerificationService.class), mock(PasswordResetService.class), formal);
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(auth.requireVerified(any())).thenReturn(new TokenService.Claims(student, UUID.randomUUID()));
        doThrow(new ApiFailure(403, "FORMAL_ASSESSMENT_ACTIVE", "Finish the assessment first.")).when(formal).assertNoActiveSession(eq(student), anyString());
        assertEquals("FORMAL_ASSESSMENT_ACTIVE", assertThrows(ApiFailure.class, () -> controller.hint(request, hintRequest())).code());
        assertEquals("FORMAL_ASSESSMENT_ACTIVE", assertThrows(ApiFailure.class, () -> controller.ask(request, hintRequest())).code());
        verify(formal).assertNoActiveSession(student, "hint");
        verify(formal).assertNoActiveSession(student, "ai");
        verifyNoInteractions(learning);
    }

    private ObjectNode left(ObjectNode payload) {
        ObjectNode input = json.createObjectNode();
        input.putArray("events").addObject().put("type", "activity_left").set("payload", payload);
        return input;
    }

    private ObjectNode visit() {
        ObjectNode p = json.createObjectNode().put("activityId", "1.1-E1").put("activeMs", 5000);
        p.putObject("viewer").put("runs", 1).put("stepsViewed", 4).put("stepsTotal", 6).put("maxStep", 5);
        p.putObject("playback").put("play", 1).put("pause", 1).put("replay", 0).put("narratedSteps", 3).put("speechErrors", 1);
        return p;
    }

    @Test void aVisitCarriesStepsViewedAndPlaybackCounts() {
        var stored = service.appendClient(student, left(visit())).get(0).path("payload");
        assertEquals(4, stored.path("viewer").path("stepsViewed").asInt());
        assertEquals(1, stored.path("playback").path("speechErrors").asInt());
        assertDoesNotThrow(() -> service.appendClient(student, left(json.createObjectNode().put("activityId", "1.1-E1").put("activeMs", 10))));
    }

    @Test void malformedVisitRecordsAreRefused() {
        ObjectNode extra = visit().put("code", "int main(void){}");
        ObjectNode missing = visit();
        ((ObjectNode) missing.get("viewer")).remove("maxStep");
        ObjectNode negative = visit();
        ((ObjectNode) negative.get("viewer")).put("runs", -1);
        ObjectNode text = visit();
        ((ObjectNode) text.get("playback")).put("play", "1");
        ObjectNode fraction = visit();
        ((ObjectNode) fraction.get("playback")).put("pause", 1.5);
        ObjectNode unknown = visit();
        ((ObjectNode) unknown.get("playback")).put("volume", 3);
        ObjectNode huge = visit();
        ((ObjectNode) huge.get("viewer")).put("stepsTotal", 100001);
        for (ObjectNode bad : new ObjectNode[]{extra, missing, negative, text, fraction, unknown, huge}) {
            assertEquals(422, assertThrows(ApiFailure.class, () -> service.appendClient(student, left(bad))).status(), bad.toString());
        }
        verify(db, never()).update(startsWith("insert into app.progress_events"), any(Object[].class));
    }

    // ---- D29: one record per visit, laboratory engagement

    private static final String VISIT = "6f1c3b0e-2a4d-4c55-9a7e-3d2f1b0c9e88";

    @Test void aVisitIdIsAcceptedAndASecondRecordOfTheSameVisitIsSkipped() {
        when(db.queryForObject(startsWith("select count(*)"), eq(Integer.class), any(), any(), any())).thenReturn(0, 1);
        var first = service.appendClient(student, left(visit().put("visitId", VISIT)));
        assertEquals(1, first.size());
        assertEquals(VISIT, first.get(0).path("payload").path("visitId").asText());
        var again = service.appendClient(student, left(visit().put("visitId", VISIT).put("recovered", true)));
        assertEquals(0, again.size()); // already stored: nothing appended
        verify(db, times(1)).update(startsWith("insert into app.progress_events"), any(), any(), any(), eq("activity_left"), anyString());
    }

    @Test void twoCopiesOfOneVisitInOneRequestAreStoredOnce() {
        when(db.queryForObject(startsWith("select count(*)"), eq(Integer.class), any(), any(), any())).thenReturn(0);
        ObjectNode input = json.createObjectNode();
        var events = input.putArray("events");
        events.addObject().put("type", "activity_left").set("payload", visit().put("visitId", VISIT));
        events.addObject().put("type", "activity_left").set("payload", visit().put("visitId", VISIT).put("recovered", true));
        assertEquals(1, service.appendClient(student, input).size());
    }

    @Test void aMalformedVisitIdOrRecoveredFlagIsRefused() {
        assertEquals(422, assertThrows(ApiFailure.class, () -> service.appendClient(student, left(visit().put("visitId", "not-a-uuid")))).status());
        assertEquals(422, assertThrows(ApiFailure.class, () -> service.appendClient(student, left(visit().put("recovered", "yes")))).status());
        ObjectNode opened = json.createObjectNode();
        opened.putArray("events").addObject().put("type", "activity_opened").set("payload", json.createObjectNode().put("activityId", "1.1-E1").put("code", "x"));
        assertEquals(422, assertThrows(ApiFailure.class, () -> service.appendClient(student, opened)).status());
    }

    private ObjectNode labLeft(ObjectNode extra) {
        ObjectNode p = json.createObjectNode().put("module", "functions").put("experimentId", "body").put("visitId", VISIT).put("activeMs", 2000);
        p.putObject("playback").put("play", 1).put("pause", 0).put("replay", 0).put("narratedSteps", 2).put("speechErrors", 0);
        p.setAll(extra);
        ObjectNode input = json.createObjectNode();
        input.putArray("events").addObject().put("type", "lab_left").set("payload", p);
        return input;
    }

    @Test void laboratoryEngagementIsRefusedUntilItsMigrationIsApplied() {
        when(db.queryForObject(contains("pg_constraint"), eq(Boolean.class))).thenReturn(false);
        var failure = assertThrows(ApiFailure.class, () -> service.appendClient(student, labLeft(json.createObjectNode())));
        assertEquals(422, failure.status());
        assertTrue(failure.getMessage().contains("not available"));
        verify(db, never()).update(startsWith("insert into app.progress_events"), any(Object[].class));
    }

    @Test void laboratoryEngagementIsStoredOnceWhenProvisioned() {
        when(db.queryForObject(contains("pg_constraint"), eq(Boolean.class))).thenReturn(true);
        when(db.queryForObject(startsWith("select count(*)"), eq(Integer.class), any(), any(), any())).thenReturn(0, 1);
        var stored = service.appendClient(student, labLeft(json.createObjectNode()));
        assertEquals("client", stored.get(0).path("payload").path("provenance").path("reportedBy").asText());
        assertEquals(0, service.appendClient(student, labLeft(json.createObjectNode())).size());
        assertEquals(422, assertThrows(ApiFailure.class, () -> service.appendClient(student, labLeft(json.createObjectNode().put("code", "int main(void){}")))).status());
        assertEquals(422, assertThrows(ApiFailure.class, () -> service.appendClient(student, labLeft(json.createObjectNode().put("module", "files")))).status());
    }
}
