package com.cforge.backend.formal;

import com.cforge.backend.api.ApiFailure;
import com.cforge.backend.grading.GradingClient;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class FormalAssessmentServiceTest {
    private final ObjectMapper json = new ObjectMapper();
    private final JdbcTemplate db = mock(JdbcTemplate.class);
    private final GradingClient grading = mock(GradingClient.class);
    private final UUID student = UUID.randomUUID();
    private static final Instant NOW = Instant.now();

    private static FormalAssessmentService.Session session(String status, Instant from, Instant until) {
        return new FormalAssessmentService.Session(UUID.randomUUID(), "pre", "FORM-A", status, from, until, null);
    }

    /** The service with a fixed current session (the database lookup is exercised against the test database). */
    private FormalAssessmentService with(FormalAssessmentService.Session s) {
        return new FormalAssessmentService(db, json, grading) {
            @Override boolean provisioned() { return true; }
            @Override Optional<Session> current(UUID id) { return Optional.ofNullable(s); }
        };
    }

    @Test void effectiveStatusFollowsTheAuthorizedWindow() {
        assertEquals("authorized", session("authorized", NOW.minusSeconds(60), NOW.plusSeconds(3600)).effective(NOW));
        assertEquals("not_yet_open", session("authorized", NOW.plusSeconds(60), NOW.plusSeconds(3600)).effective(NOW));
        assertEquals("expired", session("authorized", NOW.minusSeconds(60), NOW.minusSeconds(1)).effective(NOW));
        assertEquals("expired", session("in_progress", NOW.minusSeconds(60), NOW).effective(NOW));
        assertEquals("in_progress", session("in_progress", NOW.minusSeconds(60), NOW.plusSeconds(60)).effective(NOW));
    }

    @Test void learningRequestsAreRefusedOnlyDuringAnInProgressSession() {
        var running = with(session("in_progress", NOW.minus(Duration.ofMinutes(5)), NOW.plus(Duration.ofHours(1))));
        var failure = assertThrows(ApiFailure.class, () -> running.assertNoActiveSession(student, "hint"));
        assertEquals(403, failure.status());
        assertEquals("FORMAL_ASSESSMENT_ACTIVE", failure.code());
        assertDoesNotThrow(() -> with(session("authorized", NOW.minusSeconds(1), NOW.plusSeconds(60))).assertNoActiveSession(student, "hint"));
        assertDoesNotThrow(() -> with(session("in_progress", NOW.minusSeconds(120), NOW.minusSeconds(1))).assertNoActiveSession(student, "hint"));
        assertDoesNotThrow(() -> with(null).assertNoActiveSession(student, "hint"));
    }

    @Test void withoutTheMigrationTheModeIsOffAndNothingIsQueried() {
        when(db.queryForObject(anyString(), eq(Boolean.class))).thenReturn(false);
        var service = new FormalAssessmentService(db, json, grading);
        var result = service.session(student);
        assertFalse(result.path("provisioned").asBoolean());
        assertTrue(result.path("session").isNull());
        assertDoesNotThrow(() -> service.assertNoActiveSession(student, "evaluation"));
        verify(db, never()).query(anyString(), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class));
    }

    @Test void startRequiresAnOpenAuthorizationAndAUsableForm() {
        assertEquals("NO_FORMAL_SESSION", assertThrows(ApiFailure.class, () -> with(null).start(student)).code());
        var early = with(session("authorized", NOW.plusSeconds(600), NOW.plusSeconds(3600)));
        assertEquals("FORMAL_SESSION_NOT_YET_OPEN", assertThrows(ApiFailure.class, () -> early.start(student)).code());
        var open = with(session("authorized", NOW.minusSeconds(60), NOW.plusSeconds(3600)));
        when(grading.call(eq("/formal/tasks"), any())).thenThrow(new ApiFailure(409, "FORM_NOT_VALIDATED", "fixture"));
        assertEquals("FORM_NOT_VALIDATED", assertThrows(ApiFailure.class, () -> open.start(student)).code());
        verify(db, never()).update(contains("in_progress"), any(Object[].class));
    }

    @Test void submissionsAndFinishNeedAnInProgressSession() {
        var authorized = with(session("authorized", NOW.minusSeconds(60), NOW.plusSeconds(3600)));
        var body = json.createObjectNode().put("taskId", "T-1");
        assertEquals("FORMAL_SESSION_AUTHORIZED", assertThrows(ApiFailure.class, () -> authorized.submit(student, body)).code());
        assertEquals("FORMAL_SESSION_AUTHORIZED", assertThrows(ApiFailure.class, () -> authorized.finish(student)).code());
        var expired = with(session("in_progress", NOW.minusSeconds(7200), NOW.minusSeconds(1)));
        assertEquals("FORMAL_SESSION_EXPIRED", assertThrows(ApiFailure.class, () -> expired.submit(student, body)).code());
        verify(grading, never()).call(eq("/formal/evaluate"), any());
    }
}
