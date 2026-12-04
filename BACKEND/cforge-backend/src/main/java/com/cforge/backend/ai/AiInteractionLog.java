package com.cforge.backend.ai;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.UUID;

/**
 * FR-AI-11 / FR-AI-08 (D28): one record per hint or tutor request that reaches the AI step, whether or not the AI service
 * was called. Metadata only: no student question (students choose fixed questions), no curated text, no AI response.
 * Written to app.ai_interactions once that migration (supabase/ai_interactions.sql) is applied; always also written to the
 * server log as an `ai_interaction` line, so the record is not lost if the table is missing or the insert fails.
 */
@Service
public class AiInteractionLog {
    private static final Logger log = LoggerFactory.getLogger(AiInteractionLog.class);

    /**
     * `kind`: hint or ask; `question`: the tutor question (ask only); `level`: hints only; `outcome`: accepted, rejected,
     * unavailable or not_called; `reason`: the filter rule or why no call was made; `fallback`: the rule-based text was shown.
     */
    public record Interaction(UUID student, UUID assistEventId, String kind, String question, String activityId,
                              String difficulty, Integer level, boolean providerCalled, String model,
                              String outcome, String reason, boolean fallback, String releaseId) {}

    private final JdbcTemplate db;
    private volatile Boolean provisioned;

    public AiInteractionLog(JdbcTemplate db) {
        this.db = db;
    }

    boolean provisioned() {
        Boolean p = provisioned;
        if (p == null) {
            try {
                p = Boolean.TRUE.equals(db.queryForObject("select to_regclass('app.ai_interactions') is not null", Boolean.class));
            } catch (RuntimeException e) {
                return false; // not cached: checked again on the next request
            }
            provisioned = p;
            log.info("ai_interactions table {}", p ? "found: AI interaction records are stored" : "missing: AI interaction records go to the log only");
        }
        return p;
    }

    public void record(Interaction i) {
        log.info("ai_interaction student={} event={} kind={} question={} activity={} difficulty={} level={} called={} outcome={} reason={} fallback={} release={}",
                i.student(), i.assistEventId(), i.kind(), i.question(), i.activityId(), i.difficulty(), i.level(), i.providerCalled(),
                i.outcome(), i.reason(), i.fallback(), i.releaseId());
        if (!provisioned()) return;
        try {
            db.update("insert into app.ai_interactions(student_id,assist_event_id,kind,question,activity_id,difficulty,level,provider_called,model,outcome,reason,fallback,release_id) values (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    i.student(), i.assistEventId(), i.kind(), i.question(), i.activityId(), i.difficulty(), i.level(), i.providerCalled(),
                    i.model(), i.outcome(), i.reason(), i.fallback(), i.releaseId());
        } catch (RuntimeException e) {
            // the guidance is already decided and the log line above keeps the record; never shown to the student
            log.warn("ai_interaction record not stored: {}", e.getClass().getSimpleName());
        }
    }
}
