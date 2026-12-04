package com.cforge.backend.formal;

import com.cforge.backend.api.ApiFailure;
import com.cforge.backend.api.RequestValues;
import com.cforge.backend.grading.GradingClient;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Formal Assessment Mode (SRS FR-FAM-01 to FR-FAM-15). Sessions are authorized by the researchers outside the application
 * (supabase/formal_assessment.sql, app.authorize_formal_session); CForge has no researcher role or dashboard. Records are
 * kept in their own tables, never in app.progress_events, so they cannot influence the adaptive engine and are not touched
 * by Reset Learning Progress. While a session is in progress, the learning, tutor and AI endpoints are refused by the
 * backend (FR-FAM-07, FR-FAM-08, FR-FAM-12), and each refusal is logged for the audit.
 */
@Service
public class FormalAssessmentService {
    private static final Logger log = LoggerFactory.getLogger(FormalAssessmentService.class);
    static final List<String> RESTRICTIONS = List.of(
            "No execution or memory visualizer", "No Interactive Concept Playgrounds", "No AI Virtual Instructor",
            "No voice-over", "No hints or concept references", "No adaptive recommendations, difficulty changes or remediation",
            "Compiler and runtime messages only; no corrective feedback or reference solutions");

    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final GradingClient grading;
    private volatile Boolean provisioned;

    public FormalAssessmentService(JdbcTemplate db, ObjectMapper json, GradingClient grading) {
        this.db = db;
        this.json = json;
        this.grading = grading;
    }

    /** A session as stored, with its effective status: an authorized or in-progress session past its end time is "expired". */
    public record Session(UUID id, String phase, String formId, String status, Instant validFrom, Instant expiresAt, Instant startedAt) {
        String effective(Instant now) {
            boolean open = "authorized".equals(status) || "in_progress".equals(status);
            if (open && !expiresAt.isAfter(now)) return "expired";
            if ("authorized".equals(status) && validFrom.isAfter(now)) return "not_yet_open";
            return status;
        }
        boolean inProgress(Instant now) { return "in_progress".equals(effective(now)); }
    }

    /** The formal tables exist only after supabase/formal_assessment.sql is applied; until then the mode is off. */
    boolean provisioned() {
        Boolean p = provisioned;
        if (p == null) {
            p = Boolean.TRUE.equals(db.queryForObject(
                    "select to_regclass('app.formal_assessment_sessions') is not null and to_regclass('app.formal_assessment_records') is not null",
                    Boolean.class));
            provisioned = p;
        }
        return p;
    }

    /** The student's current session: the latest one that is not void and not completed. */
    Optional<Session> current(UUID student) {
        if (!provisioned()) return Optional.empty();
        return db.query("""
                select id, phase, form_id, status, valid_from, expires_at, started_at from app.formal_assessment_sessions
                where student_id=? and status in ('authorized','in_progress') order by authorized_at desc limit 1
                """, (row, n) -> new Session(row.getObject("id", UUID.class), row.getString("phase"), row.getString("form_id"),
                row.getString("status"), row.getTimestamp("valid_from").toInstant(), row.getTimestamp("expires_at").toInstant(),
                row.getTimestamp("started_at") == null ? null : row.getTimestamp("started_at").toInstant()), student).stream().findFirst();
    }

    /** FR-FAM-08: refuse a learning, tutor or AI request while a formal session is in progress (audited in the log). */
    public void assertNoActiveSession(UUID student, String request) {
        Optional<Session> s = current(student);
        if (s.isPresent() && s.get().inProgress(Instant.now())) {
            log.info("FORMAL_GUARD refused {} during formal session {}", request, s.get().id());
            throw new ApiFailure(403, "FORMAL_ASSESSMENT_ACTIVE",
                    "This is not available during a formal assessment. Finish the assessment first.");
        }
    }

    public JsonNode session(UUID student) {
        ObjectNode result = json.createObjectNode().put("provisioned", provisioned());
        Optional<Session> s = current(student);
        if (s.isEmpty()) {
            result.putNull("session");
            return result;
        }
        Session x = s.get();
        ObjectNode session = result.putObject("session");
        session.put("id", x.id().toString()).put("phase", x.phase()).put("formId", x.formId())
                .put("status", x.effective(Instant.now())).put("validFrom", x.validFrom().toString()).put("expiresAt", x.expiresAt().toString());
        if (x.startedAt() != null) session.put("startedAt", x.startedAt().toString());
        ArrayNode restrictions = session.putArray("restrictions");
        RESTRICTIONS.forEach(restrictions::add);
        return result;
    }

    private Session requireOpen(UUID student, String expected) {
        Session s = current(student).orElseThrow(() -> new ApiFailure(404, "NO_FORMAL_SESSION", "No formal assessment session is open for you."));
        String status = s.effective(Instant.now());
        if (!expected.equals(status)) {
            throw new ApiFailure(409, "FORMAL_SESSION_" + status.toUpperCase(),
                    switch (status) {
                        case "expired" -> "This formal assessment session has ended.";
                        case "not_yet_open" -> "This formal assessment session has not opened yet.";
                        default -> "The formal assessment session is not in the required state.";
                    });
        }
        return s;
    }

    @Transactional
    public JsonNode start(UUID student) {
        Session s = requireOpen(student, "authorized");
        // the form must still be usable (validated, or a fixture in a test environment) before anything is recorded
        JsonNode form = grading.call("/formal/tasks", json.createObjectNode().put("formId", s.formId())).path("form");
        db.update("update app.formal_assessment_sessions set status='in_progress', started_at=now(), form_version=? where id=? and status='authorized'",
                form.path("version").asText(null), s.id());
        return session(student);
    }

    public JsonNode tasks(UUID student) {
        Session s = requireOpen(student, "in_progress");
        return grading.call("/formal/tasks", json.createObjectNode().put("formId", s.formId()));
    }

    /** FR-FAM-09, FR-FAM-10: grade and store as a formal record; the student gets compiler and runtime messages only. */
    @Transactional
    public JsonNode submit(UUID student, JsonNode input) {
        RequestValues.object(input);
        db.queryForObject("select id from app.students where id=? for update", UUID.class, student);
        Session s = requireOpen(student, "in_progress");
        String taskId = RequestValues.text(input, "taskId", 64);
        UUID requestId = null;
        if (input.hasNonNull("clientRequestId")) {
            try { requestId = UUID.fromString(RequestValues.text(input, "clientRequestId", 36)); }
            catch (IllegalArgumentException e) { throw ApiFailure.validation("Invalid request id."); }
            var repeat = db.query("select submission_no from app.formal_assessment_records where session_id=? and client_request_id=?",
                    (row, n) -> row.getInt("submission_no"), s.id(), requestId);
            if (!repeat.isEmpty()) return json.createObjectNode().put("taskId", taskId).put("submissionNo", repeat.get(0)).put("recorded", true).put("replay", true);
        }
        Integer previous = db.queryForObject("select count(*) from app.formal_assessment_records where session_id=? and task_id=?", Integer.class, s.id(), taskId);
        int submissionNo = (previous == null ? 0 : previous) + 1;
        ObjectNode body = json.createObjectNode().put("formId", s.formId()).put("taskId", taskId).put("submissionNo", submissionNo);
        body.set("submission", input.path("submission"));
        if (body.toString().length() > 250000) throw ApiFailure.validation("Request too large.");
        JsonNode graded = grading.call("/formal/evaluate", body);
        db.update("""
                insert into app.formal_assessment_records(id, session_id, student_id, task_id, submission_no, submission, evaluation,
                  score_satisfied, score_applicable, form_version, client_request_id, provenance)
                values (?,?,?,?,?,cast(? as jsonb),cast(? as jsonb),?,?,?,?,cast(? as jsonb))
                """, UUID.randomUUID(), s.id(), student, taskId, submissionNo, input.path("submission").toString(),
                graded.path("evaluation").toString(), graded.path("score").path("satisfied").asInt(),
                graded.path("score").path("applicable").asInt(), graded.path("formVersion").asText(), requestId,
                graded.path("provenance").toString());
        ObjectNode result = ((ObjectNode) graded.path("student")).deepCopy();
        result.put("taskId", taskId).put("submissionNo", submissionNo).put("recorded", true);
        return result;
    }

    @Transactional
    public JsonNode finish(UUID student) {
        Session s = requireOpen(student, "in_progress");
        db.update("update app.formal_assessment_sessions set status='completed', finished_at=now(), finish_reason='student' where id=? and status='in_progress'", s.id());
        return json.createObjectNode().put("finished", true).put("sessionId", s.id().toString());
    }
}
