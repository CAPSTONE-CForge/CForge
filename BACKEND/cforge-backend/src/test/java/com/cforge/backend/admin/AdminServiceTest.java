package com.cforge.backend.admin;

import com.cforge.backend.api.ApiFailure;
import com.cforge.backend.auth.AuthService;
import com.cforge.backend.auth.TokenService;
import com.cforge.backend.progress.LearningService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AdminServiceTest {
    private final JdbcTemplate db = mock(JdbcTemplate.class);
    private final AuthService auth = mock(AuthService.class);
    private final LearningService learning = mock(LearningService.class);
    private final UUID adminId = UUID.randomUUID();

    private AdminService service(String allowlist) {
        return new AdminService(db, new ObjectMapper(), auth, learning, allowlist);
    }

    @Test
    void onlyVerifiedAllowlistedAccountsAreAuthorized() {
        when(auth.requireVerified("Bearer admin-token")).thenReturn(new TokenService.Claims(adminId, UUID.randomUUID()));
        when(db.queryForObject("select lower(email) from app.students where id=?", String.class, adminId))
                .thenReturn("admin@example.com");

        assertEquals(adminId, service(" other@example.com, ADMIN@example.com ").requireAdmin("Bearer admin-token"));
    }

    @Test
    void accountOutsideTheAllowlistIsForbidden() {
        when(auth.requireVerified("Bearer student-token")).thenReturn(new TokenService.Claims(adminId, UUID.randomUUID()));
        when(db.queryForObject("select lower(email) from app.students where id=?", String.class, adminId))
                .thenReturn("student@example.com");

        ApiFailure failure = assertThrows(ApiFailure.class, () -> service("admin@example.com").requireAdmin("Bearer student-token"));

        assertEquals(403, failure.status());
        assertEquals("FORBIDDEN", failure.code());
    }

    @Test
    void accountWithFormalOrAiResearchRecordsCannotBeDeleted() {
        UUID target = UUID.randomUUID();
        doReturn(List.of(target)).when(db).query(
                eq("select id from app.students where id=? for update"), any(RowMapper.class), eq(target));
        when(db.queryForObject("select to_regclass(?) is not null", Boolean.class, "app.formal_assessment_sessions")).thenReturn(true);
        when(db.queryForObject("select to_regclass(?) is not null", Boolean.class, "app.formal_assessment_records")).thenReturn(true);
        when(db.queryForObject("select to_regclass(?) is not null", Boolean.class, "app.ai_interactions")).thenReturn(true);
        when(db.queryForObject("select count(*) from app.formal_assessment_sessions where student_id=?", Long.class, target)).thenReturn(0L);
        when(db.queryForObject("select count(*) from app.formal_assessment_records where student_id=?", Long.class, target)).thenReturn(1L);
        when(db.queryForObject("select count(*) from app.ai_interactions where student_id=?", Long.class, target)).thenReturn(0L);

        ApiFailure failure = assertThrows(ApiFailure.class, () -> service("admin@example.com").deleteStudent(adminId, target));

        assertEquals(409, failure.status());
        assertEquals("CONFLICT", failure.code());
        verify(db, never()).update(eq("delete from app.students where id=?"), eq(target));
        verify(db, never()).update(contains("app.admin_audit_log"), any(Object[].class));
    }
}
