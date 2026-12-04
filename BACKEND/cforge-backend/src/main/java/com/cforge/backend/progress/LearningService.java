package com.cforge.backend.progress;

import com.cforge.backend.api.ApiFailure;
import com.cforge.backend.ai.AiTutorService;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import com.cforge.backend.api.RequestValues;
import com.cforge.backend.api.Times;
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
    private static final Set<String> CLIENT_EVENTS = Set.of("assist", "diagnostic_completed", "diagnostic_reset", "lab_run", "activity_opened", "activity_left", "lab_left");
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

    /** Versions in use (content, release, model, thresholds, engine, software), from the grading service; cached. */
    private volatile JsonNode versions;

    private JsonNode versions() {
        JsonNode v = versions;
        if (v == null) {
            try {
                v = grading.call("/versions", json.createObjectNode());
                versions = v;
            } catch (RuntimeException e) {
                // recorded as unknown rather than refusing the student's event
                return json.createObjectNode().put("unavailable", true);
            }
        }
        return v;
    }

    /** Provenance of an event the browser reports: not tamper-proof (data dictionary: reportedBy = client). */
    private ObjectNode clientProvenance() {
        ObjectNode p = json.createObjectNode().put("reportedBy", "client");
        p.set("versions", versions());
        return p;
    }

    private ObjectNode serverProvenance() {
        ObjectNode p = json.createObjectNode().put("reportedBy", "server");
        p.set("versions", versions());
        return p;
    }

    private void lock(UUID student) {
        db.queryForObject("select id from app.students where id=? for update", UUID.class, student);
    }

    public JsonNode catalog() {
        return grading.call("/catalog", json.createObjectNode());
    }

    /** The student's log goes with the request: a reserved verification activity is served only while it counts toward
     *  verification, or after the student has seen it (FR-IV-02). */
    public JsonNode activity(UUID student, String id) {
        if (id.length() > 100) throw ApiFailure.validation("Invalid activity id.");
        ObjectNode body = json.createObjectNode().put("id", id);
        body.set("events", events(student));
        return grading.call("/activity", body);
    }

    public ArrayNode events(UUID student) {
        ArrayNode result = json.createArrayNode();
        db.query("select id,ts,type,payload from app.progress_events where student_id=? and (type='progress_reset' or ts > coalesce((select max(ts) from app.progress_events where student_id=? and type='progress_reset'), '-infinity'::timestamptz)) order by ts",
                (row, n) -> {
                    ObjectNode event = json.createObjectNode().put("id", row.getString("id"))
                            .put("studentId", student.toString()).put("ts", Times.iso(row.getTimestamp("ts").toInstant()))
                            .put("schemaVersion", 1).put("type", row.getString("type"));
                    JsonNode payload = parse(row.getString("payload"));
                    // retained drafts stay in the database for authorized extraction; the student is not served them
                    if (payload instanceof ObjectNode o && o.has("retainedDrafts")) o.remove("retainedDrafts");
                    event.set("payload", payload);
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
                .put("ts", Times.iso(now)).put("schemaVersion", 1).put("type", type);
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
        Set<String> visits = new java.util.HashSet<>();
        for (JsonNode event : list) {
            String type = RequestValues.text(event, "type", 40);
            JsonNode payload = event.path("payload");
            // a provenance claim from the client is never stored; the server labels the event itself
            if (payload.isObject() && payload.has("provenance")) {
                payload = ((ObjectNode) payload).deepCopy();
                ((ObjectNode) payload).remove("provenance");
            }
            if (!CLIENT_EVENTS.contains(type) || !payload.isObject()) {
                throw ApiFailure.validation("This event type is not accepted from the client.");
            }
            if ("assist".equals(type)) {
                String kind = RequestValues.text(payload, "kind", 20);
                if (!Set.of("visualizer", "reveal", "narration", "reference").contains(kind)
                        || !Set.of("student", "system").contains(RequestValues.text(payload, "source", 20))) {
                    throw ApiFailure.validation("Hint events must be recorded by the tutor.");
                }
                activity(student, RequestValues.text(payload, "activityId", 100));
            } else if ("activity_opened".equals(type) || "activity_left".equals(type)) {
                activity(student, RequestValues.text(payload, "activityId", 100));
                if ("activity_left".equals(type) && (!payload.path("activeMs").isNumber() || payload.path("activeMs").asDouble() < 0 || payload.path("activeMs").asDouble() > 86400000)) {
                    throw ApiFailure.validation("Invalid activity duration.");
                }
                if ("activity_left".equals(type)) visitRecords(payload, Set.of("activityId", "activeMs", "visitId", "recovered", "viewer", "playback"));
                else visitRecords(payload, Set.of("activityId", "visitId"));
                // D29: one visit record per visit, even when the browser sends it twice (leaving, then a reload)
                if ("activity_left".equals(type) && alreadyRecorded(student, type, payload, visits)) continue;
            } else if ("lab_left".equals(type)) {
                // FR-PG-10, D29: per-visit engagement with a laboratory experiment; supplementary, never competency evidence
                if (!labEngagementProvisioned()) throw ApiFailure.validation("Laboratory engagement records are not available yet.");
                if (!Set.of("functions", "pointers", "params").contains(RequestValues.text(payload, "module", 30))
                        || RequestValues.text(payload, "experimentId", 100).isBlank()) {
                    throw ApiFailure.validation("Invalid lab.");
                }
                if (payload.has("activeMs") && (!payload.path("activeMs").isNumber() || payload.path("activeMs").asDouble() < 0 || payload.path("activeMs").asDouble() > 86400000)) {
                    throw ApiFailure.validation("Invalid activity duration.");
                }
                visitRecords(payload, Set.of("module", "experimentId", "activeMs", "visitId", "recovered", "viewer", "playback"));
                if (alreadyRecorded(student, type, payload, visits)) continue;
            } else if ("lab_run".equals(type)) {
                if (!Set.of("functions", "pointers", "params").contains(RequestValues.text(payload, "module", 30))
                        || RequestValues.text(payload, "experimentId", 100).isBlank()) {
                    throw ApiFailure.validation("Invalid lab.");
                }
                // FR-PG-04: an optional prediction recorded with the run (formative only, FR-PG-10); no other fields
                if (payload.has("prediction")) RequestValues.text(payload, "prediction", 300);
                for (java.util.Iterator<String> fields = payload.fieldNames(); fields.hasNext(); ) {
                    if (!Set.of("module", "experimentId", "prediction").contains(fields.next())) throw ApiFailure.validation("Invalid lab.");
                }
            } else if (!payload.isEmpty()) {
                throw ApiFailure.validation("Expected an empty diagnostic event payload.");
            }
            ObjectNode stamped = ((ObjectNode) payload).deepCopy();
            stamped.set("provenance", clientProvenance());
            output.add(append(student, type, stamped));
        }
        return output;
    }

    private static final Set<String> VIEWER = Set.of("runs", "stepsViewed", "stepsTotal", "maxStep");
    private static final Set<String> PLAYBACK = Set.of("play", "pause", "replay", "narratedSteps", "speechErrors");

    /** FR-VIS-08 / FR-VO-08 (D29): the allowed fields of a visit record; optional visit id (a UUID made by the browser),
     *  `recovered` (sent after a reload from the browser's saved copy) and per-visit visualizer and playback counts. */
    private static void visitRecords(JsonNode payload, Set<String> allowed) {
        for (java.util.Iterator<String> fields = payload.fieldNames(); fields.hasNext(); ) {
            if (!allowed.contains(fields.next())) throw ApiFailure.validation("Invalid activity record.");
        }
        if (payload.has("visitId")) {
            try {
                UUID.fromString(RequestValues.text(payload, "visitId", 36));
            } catch (IllegalArgumentException e) {
                throw ApiFailure.validation("Invalid activity record.");
            }
        }
        if (payload.has("recovered") && !payload.get("recovered").isBoolean()) throw ApiFailure.validation("Invalid activity record.");
        counts(payload.get("viewer"), VIEWER);
        counts(payload.get("playback"), PLAYBACK);
    }

    /** A visit record with this visit id is already stored (or earlier in the same request): skip it (D29). */
    private boolean alreadyRecorded(UUID student, String type, JsonNode payload, Set<String> seen) {
        if (!payload.has("visitId")) return false;
        String visit = payload.get("visitId").asText();
        if (!seen.add(type + ":" + visit)) return true;
        Integer n = db.queryForObject("select count(*) from app.progress_events where student_id=? and type=? and payload->>'visitId'=?",
                Integer.class, student, type, visit);
        return n != null && n > 0;
    }

    private volatile Boolean labEngagement;

    /** lab_left needs the event-type check extended by supabase/lab_engagement.sql; until then it is refused (422). */
    boolean labEngagementProvisioned() {
        Boolean p = labEngagement;
        if (p == null) {
            try {
                p = Boolean.TRUE.equals(db.queryForObject(
                        "select coalesce(bool_or(pg_get_constraintdef(oid) like '%lab_left%'), false) from pg_constraint where conname='progress_events_type_check'",
                        Boolean.class));
            } catch (RuntimeException e) {
                return false;
            }
            labEngagement = p;
        }
        return p;
    }

    private static void counts(JsonNode node, Set<String> keys) {
        if (node == null) return;
        if (!node.isObject() || node.size() != keys.size()) throw ApiFailure.validation("Invalid activity record.");
        for (String key : keys) {
            JsonNode value = node.get(key);
            if (value == null || !value.canConvertToInt() || !value.isIntegralNumber() || value.asInt() < 0 || value.asInt() > 100000) throw ApiFailure.validation("Invalid activity record.");
        }
    }

    public ArrayNode drafts(UUID student) {
        ArrayNode result = json.createArrayNode();
        db.query("select activity_id,code,updated_at from app.drafts where student_id=? order by activity_id",
                (row, n) -> json.createObjectNode().put("activityId", row.getString("activity_id"))
                        .put("code", row.getString("code")).put("updatedAt", Times.iso(row.getTimestamp("updated_at").toInstant())),
                student).forEach(result::add);
        return result;
    }

    @Transactional
    public ObjectNode saveDraft(UUID student, String activityId, JsonNode input) {
        String code = RequestValues.text(input, "code", 50000);
        activity(student, activityId);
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
                        .put("updatedAt", Times.iso(row.getTimestamp("updated_at").toInstant())), student, activityId);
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

    /**
     * Reset Learning Progress (FR-RST): the student returns to the new-student state. Nothing is permanently deleted while
     * the retention procedure awaits approval (decision D3): earlier events and evaluations stay in their tables and are
     * hidden from the student (only events after the last reset are served); the current editor drafts are moved into the
     * reset record. Formal assessment records live in separate tables and are not touched.
     */
    @Transactional
    public void reset(UUID student) {
        lock(student);
        long archived = 0;
        for (JsonNode event : events(student)) if (!"progress_reset".equals(event.path("type").asText())) archived++;
        ArrayNode drafts = drafts(student);
        ObjectNode payload = json.createObjectNode().put("archivedEvents", archived).put("archivedDrafts", drafts.size());
        payload.set("retainedDrafts", drafts);
        payload.set("provenance", serverProvenance());
        append(student, "progress_reset", payload);
        db.update("delete from app.drafts where student_id=?", student);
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
        // the grading service decides from the log whether this is a quick-check or a skill-check answer
        ObjectNode body = internalRequest(request);
        body.set("events", events(student));
        JsonNode graded = grading.call("/item", body);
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
            // only an evaluation recorded after the last reset can ground guidance
            var rows = db.query("select evaluation from app.evaluations where id=? and student_id=? and created_at > "
                            + "coalesce((select max(ts) from app.progress_events where student_id=? and type='progress_reset'), '-infinity'::timestamptz)",
                    (row, n) -> parse(row.getString("evaluation")), id, student, student);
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
            // Only a request that may reach the AI service counts against its rate limit. The predefined Level 1 hint of
            // a Hard practice task carries no AI context (rule-based, never sent to the model), so it is not refused by
            // the AI limit (Phase 6, PHASE6_BUG_FIXES.md B6-09).
            if (!graded.path("aiContext").asText("").isBlank()) ai.admit(student);
            return new TutorResult(graded, append(student, "assist", graded.path("payload")));
        });
    }

    /** Identifies the AI interaction record (FR-AI-11, D28) by the assist event it belongs to, with the activity's
     *  difficulty and the release in use. */
    private AiTutorService.Request tutorRecord(UUID student, String kind, JsonNode request, JsonNode event) {
        String activity = event.path("payload").path("activityId").asText(null);
        String question = "ask".equals(kind) ? request.path("question").asText(null) : null;
        String release = versions().path("release").asText(null);
        return new AiTutorService.Request(student, UUID.fromString(event.path("id").asText()), kind, question, activity,
                difficulty(activity), release);
    }

    /** easy, medium or hard from the activity id ("1.2-M3"), challenge for an integrated challenge ("IC-4"). */
    static String difficulty(String activityId) {
        if (activityId == null) return null;
        if (activityId.matches("IC-\\d+")) return "challenge";
        var m = java.util.regex.Pattern.compile("^\\d+\\.\\d+-([EMH])\\d+$").matcher(activityId);
        if (!m.matches()) return null;
        return switch (m.group(1)) { case "E" -> "easy"; case "M" -> "medium"; default -> "hard"; };
    }

    public ObjectNode hint(UUID student, JsonNode request) {
        var prepared = prepareTutor(student, request, "/hint");
        ObjectNode result = json.createObjectNode();
        result.set("hint", ai.enrich(prepared.graded().path("hint"), prepared.graded().path("aiContext"), true,
                tutorRecord(student, "hint", request, prepared.event())));
        result.set("event", prepared.event());
        return result;
    }

    public JsonNode ask(UUID student, JsonNode request) {
        var prepared = prepareTutor(student, request, "/ask");
        ObjectNode rules = json.createObjectNode().put("text", prepared.graded().path("text").asText());
        ObjectNode result = ai.enrich(rules, prepared.graded().path("aiContext"), false, tutorRecord(student, "ask", request, prepared.event()));
        result.set("event", prepared.event());
        return result;
    }
}
