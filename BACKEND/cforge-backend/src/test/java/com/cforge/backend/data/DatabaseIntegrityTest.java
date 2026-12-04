package com.cforge.backend.data;

import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

/**
 * Runs supabase/test/20_integrity_checks.sql against the separate Supabase TEST project (D13). Skipped unless
 * CFORGE_TEST_DB_URL is set, and refuses any database without the app.test_environment marker. Read-only: the
 * connection is opened read-only and every check is a SELECT.
 */
class DatabaseIntegrityTest {
    @TestFactory
    Stream<DynamicTest> everyCheckReturnsNoRows() throws Exception {
        String url = System.getenv("CFORGE_TEST_DB_URL");
        assumeTrue(url != null && !url.isBlank(), "CFORGE_TEST_DB_URL not set: database integrity tests skipped");
        String sql = Files.readString(Path.of("supabase/test/20_integrity_checks.sql"));
        List<String[]> checks = new ArrayList<>();
        for (String part : sql.split("(?m)^-- check: ")) {
            int nl = part.indexOf('\n');
            if (nl < 0 || part.startsWith("Read-only")) continue;
            String body = part.substring(nl + 1).replaceAll("(?m)^--.*$", "").trim().replaceAll(";\\s*$", "");
            if (!body.isEmpty()) checks.add(new String[]{part.substring(0, nl).trim(), body});
        }
        assertTrue(checks.size() >= 8, "integrity checks not found");
        Connection db = DriverManager.getConnection(url);
        db.setReadOnly(true);
        try (ResultSet marker = db.createStatement().executeQuery(
                "select to_regclass('app.test_environment') is not null and exists (select 1 from app.test_environment where marker = 'cforge-test-project')")) {
            marker.next();
            if (!marker.getBoolean(1)) { db.close(); fail("Not a CForge test project: refusing to run."); }
        }
        return checks.stream().map(c -> DynamicTest.dynamicTest(c[0], () -> {
            try (ResultSet rows = db.createStatement().executeQuery(c[1])) {
                assertFalse(rows.next(), "rows found: " + c[0]);
            }
        })).onClose(() -> { try { db.close(); } catch (Exception ignored) { } });
    }
}
