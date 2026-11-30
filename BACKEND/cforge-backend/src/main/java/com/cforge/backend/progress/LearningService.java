package com.cforge.backend.progress;

import com.cforge.backend.api.ApiFailure;
import com.cforge.backend.ai.AiTutorService;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import com.cforge.backend.api.RequestValues;
import com.cforge.backend.grading.GradingClient;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Set;
import java.util.UUID;

@Service
public class LearningService {
    private static final Set<String> CLIENT_EVENTS = Set.of("assist", "diagnostic_completed", "diagnostic_reset", "lab_run", "activity_opened", "activity_left");
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final GradingClient grading;

    private final AiTutorService ai;
    private final TransactionTemplate transaction;

    public LearningService(JdbcTemplate db, ObjectMapper json, GradingClient grading,
                           AiTutorService ai, PlatformTransactionManager manager) {
        this.db = db;
        this.json = json;
        this.grading = grading;
        this.ai = ai;
        this.transaction = new TransactionTemplate(manager);
    }

    private JsonNode parse(String value) {
        try {
            return json.readTree(value);
        } catch (Exception e) {
            throw new IllegalStateException("Invalid stored JSON", e);
        }
    }

    private void lock(UUID student) {
        db.queryForObject("select id from app.students where id=? for update", UUID.class, student);
    }

    public JsonNode catalog() {
        return grading.call("/catalog", json.createObjectNode());
    }

    public JsonNode activity(String id) {
        if (id.length() > 100) throw ApiFailure.validation("Invalid activity id.");
        return grading.call("/activity", json.createObjectNode().put("id", id));
    }

    public ArrayNode events(UUID student) {
        ArrayNode result = json.createArrayNode();
        db.query("select id,ts,type,payload from app.progress_events where student_id=? and (type='progress_reset' or ts > coalesce((select max(ts) from app.progress_events where student_id=? and type='progress_reset'), '-infinity'::timestamptz)) order by ts",
                (row, n) -> {
                    ObjectNode event = json.createObjectNode().put("id", row.getString("id"))
                            .put("studentId", student.toString()).put("ts", row.getTimestamp("ts").toInstant().toString())
                            .put("schemaVersion", 1).put("type", row.getString("type"));
                    event.set("payload", parse(row.getString("payload")));
                    return event;
                }, student, student).forEach(result::add);
        return result;
    }

    private ObjectNode append(UUID student, String type, JsonNode payload) {
        UUID id = UUID.randomUUID();
        Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
        Timestamp latest = db.queryForObject("select max(ts) from app.progress_events where student_id=?", Timestamp.class, student);
        if (latest != null && !now.isAfter(latest.toInstant())) {
            now = latest.toInstant().plusMillis(1);
        }
        db.update("insert into app.progress_events(id,student_id,ts,type,payload) values (?,?,?,?,cast(? as jsonb))",
                id, student, Timestamp.from(now), type, payload.toString());
        ObjectNode result = json.createObjectNode().put("id", id.toString()).put("studentId", student.toString())
                .put("ts", now.toString()).put("schemaVersion", 1).put("type", type);
        result.set("payload", payload);
        return result;
    }

    @Transactional
    public ArrayNode appendClient(UUID student, JsonNode input) {
        JsonNode list = input.path("events");
        if (!list.isArray() || list.size() > 100) {
            throw ApiFailure.validation("Provide at most 100 events.");
        }
        lock(student);
        ArrayNode output = json.createArrayNode();
        for (JsonNode event : list) {
            String type = RequestValues.text(event, "type", 40);
            JsonNode payload = event.path("payload");
            if (!CLIENT_EVENTS.contains(type) || !payload.isObject()) {
                throw ApiFailure.validation("This event type is not accepted from the client.");
            }
            if ("assist".equals(type)) {
                String kind = RequestValues.text(payload, "kind", 20);
                if (!Set.of("visualizer", "reveal", "narration", "reference").contains(kind)
                        || !Set.of("student", "system").contains(RequestValues.text(payload, "source", 20))) {
                    throw ApiFailure.validation("Hint events must be recorded by the tutor.");
                }
                activity(RequestValues.text(payload, "activityId", 100));
            } else if ("activity_opened".equals(type) || "activity_left".equals(type)) {
                activity(RequestValues.text(payload, "activityId", 100));
                if ("activity_left".equals(type) && (!payload.path("activeMs").isNumber() || payload.path("activeMs").asDouble() < 0 || payload.path("activeMs").asDouble() > 86400000)) {
                    throw ApiFailure.validation("Invalid activity duration.");
                }
            } else if ("lab_run".equals(type)) {
                if (!Set.of("functions", "pointers", "params").contains(RequestValues.text(payload, "module", 30))
                        || RequestValues.text(payload, "experimentId", 100).isBlank()) {
                    throw ApiFailure.validation("Invalid lab.");
                }
            } else if (!payload.isEmpty()) {
                throw ApiFailure.validation("Expected an empty diagnostic event payload.");
            }
            output.add(append(student, type, payload));
        }
        return output;
    }

    public ArrayNode drafts(UUID student) {
        ArrayNode result = json.createArrayNode();
        db.query("select activity_id,code,updated_at from app.drafts where student_id=? order by activity_id",
                (row, n) -> json.createObjectNode().put("activityId", row.getString("activity_id"))
                        .put("code", row.getString("code")).put("updatedAt", row.getTimestamp("updated_at").toInstant().toString()),
                student).forEach(result::add);
        return result;
    }

    @Transactional
    public ObjectNode saveDraft(UUID student, String activityId, JsonNode input) {
        String code = RequestValues.text(input, "code", 50000);
        activity(activityId);
        lock(student);
        Instant now = Instant.now().truncatedTo(ChronoUnit.MILLIS);
        boolean supplied = input.hasNonNull("updatedAt");
        Instant updated = supplied ? timestamp(input, "updatedAt") : now;
        db.update("""
                insert into app.drafts(student_id,activity_id,code,updated_at) values (?,?,?,?)
                on conflict(student_id,activity_id) do update set code=excluded.code, updated_at=excluded.updated_at
                where not ? or app.drafts.updated_at <= excluded.updated_at
                """, student, activityId, code, Timestamp.from(updated), supplied);
        return db.queryForObject("select code,updated_at from app.drafts where student_id=? and activity_id=?",
                (row,n) -> json.createObjectNode().put("activityId", activityId).put("code", row.getString("code"))
                        .put("updatedAt", row.getTimestamp("updated_at").toInstant().toString()), student, activityId);
    }

    private ObjectNode defaults() {
        ObjectNode settings = json.createObjectNode().put("theme", "light").put("sidebarCollapsed", false);
        settings.putObject("voice").put("enabled", false).put("rate", 1);
        return settings;
    }

    public JsonNode settings(UUID student) {
        var saved = db.query("select settings from app.student_settings where student_id=?",
                (row, n) -> parse(row.getString("settings")), student);
        ObjectNode result = saved.isEmpty() ? defaults() : ((ObjectNode) saved.get(0)).deepCopy();
        result.remove("thresholds");
        return result;
    }

    @Transactional
    public JsonNode saveSettings(UUID student, JsonNode input) {
        RequestValues.object(input);
        JsonNode voice = input.path("voice");
        if (!Set.of("light","dark").contains(RequestValues.text(input, "theme", 10))
                || !input.path("sidebarCollapsed").isBoolean() || !voice.path("enabled").isBoolean()
                || !voice.path("rate").isNumber() || voice.path("rate").asDouble() < 0.5
                || voice.path("rate").asDouble() > 2) {
            throw ApiFailure.validation("Invalid settings.");
        }
        ObjectNode clean = defaults();
        clean.put("theme", input.path("theme").asText()).put("sidebarCollapsed", input.path("sidebarCollapsed").asBoolean());
        clean.putObject("voice").put("enabled", voice.path("enabled").asBoolean()).put("rate", voice.path("rate").asDouble());
        lock(student);
        db.update("""
                insert into app.student_settings(student_id,settings) values (?,cast(? as jsonb))
                on conflict(student_id) do update set settings=excluded.settings
                """, student, clean.toString());
        return clean;
    }

    @Transactional
    public void reset(UUID student) {
        lock(student);
        db.update("delete from app.evaluations where student_id=?", student);
        db.update("delete from app.drafts where student_id=?", student);
        long archived = 0;
        for (JsonNode event : events(student)) if (!"progress_reset".equals(event.path("type").asText())) archived++;
        append(student, "progress_reset", json.createObjectNode().put("archivedEvents", archived));
    }

    private ObjectNode internalRequest(JsonNode request) {
        RequestValues.object(request);
        if (request.toString().length() > 250000) throw ApiFailure.validation("Request too large.");
        ObjectNode body = json.createObjectNode();
        body.set("request", request);
        return body;
    }

    private Instant timestamp(JsonNode input, String key) {
        try {
            Instant value = Instant.parse(RequestValues.text(input, key, 64));
            if (value.isAfter(Instant.now().plusSeconds(300)) || value.isBefore(Instant.parse("2000-01-01T00:00:00Z")))
                throw ApiFailure.validation("Invalid timestamp.");
            return value;
        } catch (java.time.format.DateTimeParseException e) {
            throw ApiFailure.validation("Invalid timestamp.");
        }
    }

    public record EvaluationResult(ObjectNode body, boolean replay) {}

    @Transactional
    public EvaluationResult evaluate(UUID student, JsonNode request) {
        lock(student);
        ObjectNode body = internalRequest(request);
        if (request.hasNonNull("clientRequestId")) {
            String key = RequestValues.text(request, "clientRequestId", 36);
            try { UUID.fromString(key); } catch (IllegalArgumentException e) { throw ApiFailure.validation("Invalid request id."); }
            for (JsonNode event : events(student)) {
                if ("attempt".equals(event.path("type").asText()) && key.equals(event.path("payload").path("clientRequestId").asText())) {
                    if (!event.path("payload").path("activityId").asText().equals(request.path("activityId").asText()))
                        throw new ApiFailure(409, "CONFLICT", "Request id already used for another activity.");
                    var stored = db.query("select evaluation from app.evaluations where student_id=? and id=?",
                            (row,n) -> parse(row.getString("evaluation")), student,
                            UUID.fromString(event.path("payload").path("evaluationId").asText()));
                    if (!stored.isEmpty()) {
                        ObjectNode result = json.createObjectNode();
                        result.set("evaluation", stored.get(0));
                        result.set("event", event);
                        return new EvaluationResult(result, true);
                    }
                }
            }
        }
        if (request.hasNonNull("clientSubmittedAt")) timestamp(request, "clientSubmittedAt");
        body.set("events", events(student));
        JsonNode graded = grading.call("/evaluate", body);
        JsonNode evaluation = graded.path("evaluation");
        UUID id = UUID.fromString(evaluation.path("id").asText());
        ObjectNode event = append(student, "attempt", graded.path("payload"));
        db.update("insert into app.evaluations(id,student_id,evaluation) values (?,?,cast(? as jsonb))",
                id, student, evaluation.toString());
        ObjectNode result = json.createObjectNode();
        result.set("evaluation", evaluation);
        result.set("event", event);
        return new EvaluationResult(result, false);
    }

    @Transactional
    public ObjectNode evaluateItem(UUID student, JsonNode request) {
        lock(student);
        JsonNode graded = grading.call("/item", internalRequest(request));
        ObjectNode result = json.createObjectNode();
        result.set("correct", graded.path("correct"));
        result.set("skipped", graded.path("skipped"));
        result.set("feedback", graded.path("feedback"));
        if (graded.has("output")) result.set("output", graded.get("output"));
        result.set("event", append(student, graded.path("type").asText(), graded.path("payload")));
        return result;
    }

    private ObjectNode tutorRequest(UUID student, JsonNode request) {
        ObjectNode body = internalRequest(request);
        body.set("events", events(student));
        if (request.hasNonNull("evaluationId")) {
            UUID id;
            try {
                id = UUID.fromString(RequestValues.text(request, "evaluationId", 36));
            } catch (IllegalArgumentException e) {
                throw ApiFailure.validation("Invalid evaluation id.");
            }
            var rows = db.query("select evaluation from app.evaluations where id=? and student_id=?",
                    (row, n) -> parse(row.getString("evaluation")), id, student);
            if (!rows.isEmpty()) {
                JsonNode evaluation = rows.get(0);
                if (evaluation.path("activityId").asText().equals(request.path("activityId").asText())) {
                    body.set("evaluation", evaluation);
                }
            }
        }
        return body;
    }

    private record TutorResult(JsonNode graded, ObjectNode event) {}
    private TutorResult prepareTutor(UUID student, JsonNode request, String path) {
        return transaction.execute(status -> {
            lock(student);
            JsonNode graded = grading.call(path, tutorRequest(student, request));
            ai.admit(student);
            return new TutorResult(graded, append(student, "assist", graded.path("payload")));
        });
    }

    public ObjectNode hint(UUID student, JsonNode request) {
        var prepared = prepareTutor(student, request, "/hint");
        ObjectNode result = json.createObjectNode();
        result.set("hint", ai.enrich(prepared.graded().path("hint"), prepared.graded().path("aiContext"), true));
        result.set("event", prepared.event());
        return result;
    }

    public JsonNode ask(UUID student, JsonNode request) {
        var prepared = prepareTutor(student, request, "/ask");
        ObjectNode rules = json.createObjectNode().put("text", prepared.graded().path("text").asText());
        ObjectNode result = ai.enrich(rules, prepared.graded().path("aiContext"), false);
        result.set("event", prepared.event());
        return result;
    }
}
