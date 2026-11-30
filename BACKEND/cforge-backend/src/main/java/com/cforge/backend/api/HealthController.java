package com.cforge.backend.api;

import com.cforge.backend.grading.GradingClient;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {
    private final JdbcTemplate db;
    private final GradingClient grading;
    private final ObjectMapper json;

    public HealthController(JdbcTemplate db, GradingClient grading, ObjectMapper json) {
        this.db = db;
        this.grading = grading;
        this.json = json;
    }

    @GetMapping("/api/v1/health")
    public ResponseEntity<ObjectNode> health() {
        boolean databaseReady = false;
        boolean gradingReady = false;
        try {
            Integer tables = db.queryForObject("""
                    select count(*) from information_schema.tables
                    where table_schema = 'app'
                      and table_name in ('students','sessions','student_settings',
                                         'progress_events','drafts','evaluations','email_verifications','password_resets','password_reset_requests')
                    """, Integer.class);
            databaseReady = tables != null && tables == 9;
        } catch (RuntimeException ignored) {
            // Do not return credentials or database error details.
        }
        try {
            var result = grading.call("/catalog", json.createObjectNode());
            gradingReady = result.path("objectives").isArray()
                    && result.path("activities").isArray()
                    && !result.path("activities").isEmpty()
                    && result.path("challenges").size() == 15;
        } catch (RuntimeException ignored) {
            // Report only readiness, never internal service errors.
        }
        boolean ready = databaseReady && gradingReady;
        ObjectNode result = json.createObjectNode()
                .put("status", ready ? "UP" : "DOWN")
                .put("database", databaseReady ? "UP" : "DOWN")
                .put("grading", gradingReady ? "UP" : "DOWN");
        return ResponseEntity.status(ready ? 200 : 503).body(result);
    }
}
