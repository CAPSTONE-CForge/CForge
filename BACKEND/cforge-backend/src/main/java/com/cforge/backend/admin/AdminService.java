package com.cforge.backend.admin;

import com.cforge.backend.api.ApiFailure;
import com.cforge.backend.auth.AuthService;
import com.cforge.backend.progress.LearningService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class AdminService {
    private static final int MAX_PAGE_SIZE = 100;
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final AuthService auth;
    private final LearningService learning;
    private final Set<String> adminEmails;

    public AdminService(JdbcTemplate db, ObjectMapper json, AuthService auth, LearningService learning,
                        @Value("${cforge.admin-emails:}") String configuredEmails) {
        this.db = db;
        this.json = json;
        this.auth = auth;
        this.learning = learning;
        this.adminEmails = Arrays.stream(configuredEmails.split(","))
                .map(String::trim).filter(email -> !email.isEmpty())
                .map(email -> email.toLowerCase(Locale.ROOT)).collect(Collectors.toUnmodifiableSet());
    }

    public UUID requireAdmin(String authorization) {
        UUID student = auth.requireVerified(authorization).studentId();
        String email = db.queryForObject("select lower(email) from app.students where id=?", String.class, student);
        if (email == null || !adminEmails.contains(email)) {
            throw new ApiFailure(403, "FORBIDDEN", "This account is not authorized to use the admin dashboard.");
        }
        return student;
    }

    public ObjectNode overview() {
        ObjectNode result = db.queryForObject("""
                select count(*) as accounts,
                       count(*) filter (where email_verified) as verified,
                       count(*) filter (where disabled_at is not null) as disabled,
                       count(*) filter (where created_at >= now() - interval '7 days') as created_last_7_days
                from app.students
                """, (row, n) -> json.createObjectNode()
                .put("accounts", row.getLong("accounts"))
                .put("verified", row.getLong("verified"))
                .put("disabled", row.getLong("disabled"))
                .put("created_last_7_days", row.getLong("created_last_7_days")));
        result.put("formalRecordsAvailable", tableExists("app.formal_assessment_sessions")
                && tableExists("app.formal_assessment_records"));
        result.put("aiRecordsAvailable", tableExists("app.ai_interactions"));
        return result;
    }

    public ObjectNode students(String query, int page, int pageSize) {
        validatePage(page, pageSize);
        if (query == null || query.length() > 200) throw ApiFailure.validation("Search text must be 200 characters or fewer.");
        String pattern = "%" + query.trim() + "%";
        Long total = db.queryForObject("""
                select count(*) from app.students
                where display_name ilike ? or email ilike ?
                """, Long.class, pattern, pattern);
        long offset = (long) (page - 1) * pageSize;
        var items = db.query("""
                select st.id, st.display_name, st.email, st.created_at, st.email_verified, st.disabled_at,
                       (select count(*) from app.progress_events p where p.student_id=st.id) as progress_events,
                       (select max(p.ts) from app.progress_events p where p.student_id=st.id) as last_activity
                from app.students st
                where st.display_name ilike ? or st.email ilike ?
                order by st.created_at desc, st.id
                limit ? offset ?
                """, studentMapper(), pattern, pattern, pageSize, offset);
        return pageResult(total == null ? 0 : total, page, pageSize, items);
    }

    public ObjectNode student(UUID id) {
        var found = db.query("""
                select st.id, st.display_name, st.email, st.created_at, st.email_verified, st.disabled_at,
                       (select count(*) from app.progress_events p where p.student_id=st.id) as progress_events,
                       (select max(p.ts) from app.progress_events p where p.student_id=st.id) as last_activity
                from app.students st where st.id=?
                """, studentMapper(), id);
        if (found.isEmpty()) throw notFound();
        ObjectNode result = found.get(0);
        result.put("evaluations", count("select count(*) from app.evaluations where student_id=?", id));
        result.put("drafts", count("select count(*) from app.drafts where student_id=?", id));
        result.put("formalRecords", tableExists("app.formal_assessment_records")
                ? count("select count(*) from app.formal_assessment_records where student_id=?", id) : 0);
        result.put("formalSessions", tableExists("app.formal_assessment_sessions")
                ? count("select count(*) from app.formal_assessment_sessions where student_id=?", id) : 0);
        result.put("aiInteractions", tableExists("app.ai_interactions")
                ? count("select count(*) from app.ai_interactions where student_id=?", id) : 0);
        return result;
    }

    public ObjectNode records(UUID student, String kind, int page, int pageSize) {
        validatePage(page, pageSize);
        long offset = (long) (page - 1) * pageSize;
        String countSql;
        String rowsSql;
        RowMapper<ObjectNode> mapper;
        switch (kind) {
            case "progress" -> {
                countSql = "select count(*) from app.progress_events where student_id=?";
                rowsSql = "select id, ts, type, payload from app.progress_events where student_id=? order by ts desc limit ? offset ?";
                mapper = (row, n) -> json.createObjectNode()
                        .put("id", row.getString("id"))
                        .put("createdAt", row.getTimestamp("ts").toInstant().toString())
                        .put("type", row.getString("type"))
                        .set("payload", readJson(row.getString("payload")));
            }
            case "formal" -> {
                if (!tableExists("app.formal_assessment_records")) {
                    throw unavailable("Formal assessment records are not configured.");
                }
                countSql = "select count(*) from app.formal_assessment_records where student_id=?";
                rowsSql = """
                        select id, session_id, task_id, submission_no, submission, evaluation, score_satisfied,
                               score_applicable, form_version, received_at
                        from app.formal_assessment_records where student_id=? order by received_at desc limit ? offset ?
                        """;
                mapper = (row, n) -> {
                    ObjectNode record = json.createObjectNode()
                            .put("id", row.getString("id"))
                            .put("sessionId", row.getString("session_id"))
                            .put("taskId", row.getString("task_id"))
                            .put("submissionNo", row.getInt("submission_no"))
                            .put("scoreSatisfied", row.getInt("score_satisfied"))
                            .put("scoreApplicable", row.getInt("score_applicable"))
                            .put("formVersion", row.getString("form_version"))
                            .put("receivedAt", row.getTimestamp("received_at").toInstant().toString());
                    record.set("submission", readJson(row.getString("submission")));
                    record.set("evaluation", readJson(row.getString("evaluation")));
                    return record;
                };
            }
            case "ai" -> {
                if (!tableExists("app.ai_interactions")) throw unavailable("AI interaction records are not configured.");
                countSql = "select count(*) from app.ai_interactions where student_id=?";
                rowsSql = """
                        select id, assist_event_id, kind, question, activity_id, difficulty, level, provider_called,
                               model, outcome, reason, fallback, release_id, created_at
                        from app.ai_interactions where student_id=? order by created_at desc limit ? offset ?
                        """;
                mapper = (row, n) -> {
                    ObjectNode record = json.createObjectNode()
                            .put("id", row.getString("id"))
                            .put("assistEventId", row.getString("assist_event_id"))
                            .put("kind", row.getString("kind"))
                            .put("question", row.getString("question"))
                            .put("activityId", row.getString("activity_id"))
                            .put("difficulty", row.getString("difficulty"))
                            .put("providerCalled", row.getBoolean("provider_called"))
                            .put("model", row.getString("model"))
                            .put("outcome", row.getString("outcome"))
                            .put("reason", row.getString("reason"))
                            .put("fallback", row.getBoolean("fallback"))
                            .put("releaseId", row.getString("release_id"))
                            .put("createdAt", row.getTimestamp("created_at").toInstant().toString());
                    int level = row.getInt("level");
                    if (!row.wasNull()) record.put("level", level);
                    return record;
                };
            }
            default -> throw ApiFailure.validation("Record kind must be progress, formal or ai.");
        }
        Long total = db.queryForObject(countSql, Long.class, student);
        var items = db.query(rowsSql, mapper, student, pageSize, offset);
        return pageResult(total == null ? 0 : total, page, pageSize, items);
    }

    @Transactional
    public void setDisabled(UUID actor, UUID student, boolean disabled) {
        Boolean currentlyDisabled = db.query("""
                select disabled_at is not null from app.students where id=? for update
                """, row -> row.next() ? row.getBoolean(1) : null, student);
        if (currentlyDisabled == null) throw notFound();
        if (disabled && actor.equals(student)) {
            throw new ApiFailure(409, "CONFLICT", "You cannot disable the admin account you are using.");
        }
        if (currentlyDisabled == disabled) return;
        db.update("update app.students set disabled_at=case when ? then now() else null end where id=?", disabled, student);
        if (disabled) db.update("delete from app.sessions where student_id=?", student);
        audit(actor, disabled ? "disable_account" : "restore_account", student);
    }

    @Transactional
    public void resetProgress(UUID actor, UUID student) {
        ensureStudent(student, true);
        learning.reset(student);
        audit(actor, "reset_progress", student);
    }

    @Transactional
    public void deleteStudent(UUID actor, UUID student) {
        if (actor.equals(student)) throw new ApiFailure(409, "CONFLICT", "You cannot delete the admin account you are using.");
        ensureStudent(student, true);
        long formalSessions = tableExists("app.formal_assessment_sessions")
                ? count("select count(*) from app.formal_assessment_sessions where student_id=?", student) : 0;
        long formalRecords = tableExists("app.formal_assessment_records")
                ? count("select count(*) from app.formal_assessment_records where student_id=?", student) : 0;
        long aiRecords = tableExists("app.ai_interactions")
                ? count("select count(*) from app.ai_interactions where student_id=?", student) : 0;
        if (formalSessions > 0 || formalRecords > 0 || aiRecords > 0) {
            throw new ApiFailure(409, "CONFLICT",
                    "This account cannot be deleted because it has formal assessment or AI research records.");
        }
        db.update("delete from app.students where id=?", student);
        audit(actor, "delete_account", student);
    }

    private void ensureStudent(UUID student, boolean lock) {
        String sql = lock ? "select id from app.students where id=? for update" : "select id from app.students where id=?";
        if (db.query(sql, (row, n) -> row.getObject("id", UUID.class), student).isEmpty()) throw notFound();
    }

    private void audit(UUID actor, String action, UUID target) {
        db.update("""
                insert into app.admin_audit_log(actor_student_id, action, target_student_id, details)
                values (?,?,?,cast(? as jsonb))
                """, actor, action, target, "{}");
    }

    private long count(String sql, UUID student) {
        Long value = db.queryForObject(sql, Long.class, student);
        return value == null ? 0 : value;
    }

    private boolean tableExists(String table) {
        return Boolean.TRUE.equals(db.queryForObject("select to_regclass(?) is not null", Boolean.class, table));
    }

    private RowMapper<ObjectNode> studentMapper() {
        return (row, n) -> {
            ObjectNode result = json.createObjectNode()
                    .put("id", row.getString("id"))
                    .put("displayName", row.getString("display_name"))
                    .put("email", row.getString("email"))
                    .put("createdAt", row.getTimestamp("created_at").toInstant().toString())
                    .put("emailVerified", row.getBoolean("email_verified"))
                    .put("disabled", row.getTimestamp("disabled_at") != null)
                    .put("progressEvents", row.getLong("progress_events"));
            Timestamp lastActivity = row.getTimestamp("last_activity");
            if (lastActivity != null) result.put("lastActivity", lastActivity.toInstant().toString());
            return result;
        };
    }

    private ObjectNode pageResult(long total, int page, int pageSize, Iterable<ObjectNode> items) {
        ObjectNode result = json.createObjectNode().put("total", total).put("page", page).put("pageSize", pageSize);
        ArrayNode array = result.putArray("items");
        items.forEach(array::add);
        return result;
    }

    private JsonNode readJson(String value) {
        try {
            return json.readTree(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Stored admin record contains invalid JSON.", e);
        }
    }

    private void validatePage(int page, int pageSize) {
        if (page < 1 || page > 1_000_000 || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
            throw ApiFailure.validation("Page must be between 1 and 1,000,000 and pageSize must be between 1 and 100.");
        }
    }

    private ApiFailure unavailable(String message) {
        return new ApiFailure(409, "CONFLICT", message);
    }

    private ApiFailure notFound() {
        return new ApiFailure(404, "NOT_FOUND", "The requested student was not found.");
    }
}
