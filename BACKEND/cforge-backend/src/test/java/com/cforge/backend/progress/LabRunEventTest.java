package com.cforge.backend.progress;

import com.cforge.backend.ai.AiTutorService;
import com.cforge.backend.api.ApiFailure;
import com.cforge.backend.grading.GradingClient;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** FR-PG-04 / FR-PG-10: a lab run may carry a short prediction and nothing else. No database is used (mocks only). */
class LabRunEventTest {
    private final ObjectMapper json = new ObjectMapper();
    private final JdbcTemplate db = mock(JdbcTemplate.class);
    private final LearningService service = new LearningService(db, json, mock(GradingClient.class), mock(AiTutorService.class), mock(PlatformTransactionManager.class));
    private final UUID student = UUID.randomUUID();

    private ObjectNode labRun(ObjectNode payload) {
        ObjectNode input = json.createObjectNode();
        input.putArray("events").addObject().put("type", "lab_run").set("payload", payload);
        return input;
    }

    private ObjectNode payload() {
        return json.createObjectNode().put("module", "functions").put("experimentId", "body");
    }

    @Test void storesAPredictionWithTheRun() {
        var result = service.appendClient(student, labRun(payload().put("prediction", "it prints 8")));
        assertEquals("it prints 8", result.get(0).path("payload").path("prediction").asText());
        assertEquals("client", result.get(0).path("payload").path("provenance").path("reportedBy").asText());
        verify(db).update(startsWith("insert into app.progress_events"), any(), any(), any(), eq("lab_run"), contains("it prints 8"));
    }

    @Test void acceptsARunWithoutAPrediction() {
        assertDoesNotThrow(() -> service.appendClient(student, labRun(payload())));
    }

    @Test void refusesAnOverLongPredictionOrAnyOtherField() {
        assertEquals(422, assertThrows(ApiFailure.class, () -> service.appendClient(student, labRun(payload().put("prediction", "x".repeat(301))))).status());
        assertEquals(422, assertThrows(ApiFailure.class, () -> service.appendClient(student, labRun(payload().put("prediction", 8)))).status());
        assertEquals(422, assertThrows(ApiFailure.class, () -> service.appendClient(student, labRun(payload().put("code", "int main(void){}")))).status());
        verify(db, never()).update(startsWith("insert into app.progress_events"), any(Object[].class));
    }
}
