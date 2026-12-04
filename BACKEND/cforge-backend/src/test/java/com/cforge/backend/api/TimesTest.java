package com.cforge.backend.api;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Phase 6 B6-08: event times sent to the client sort as strings in time order (the adaptive engine compares them). */
class TimesTest {
    @Test
    void alwaysThreeDigitMilliseconds() {
        assertEquals("2026-12-04T03:22:31.000Z", Times.iso(Instant.parse("2026-12-04T03:22:31Z")));
        assertEquals("2026-12-04T03:22:31.020Z", Times.iso(Instant.parse("2026-12-04T03:22:31.020Z")));
        assertEquals("2026-12-04T03:22:31.999Z", Times.iso(Instant.parse("2026-12-04T03:22:31.999Z")));
    }

    @Test
    void stringOrderIsTimeOrderWithinOneSecond() {
        List<Instant> times = List.of(Instant.parse("2026-12-04T03:22:31Z"), Instant.parse("2026-12-04T03:22:31.020Z"), Instant.parse("2026-12-04T03:22:31.029Z"));
        List<String> strings = new ArrayList<>(times.stream().map(Times::iso).toList());
        List<String> sorted = new ArrayList<>(strings);
        Collections.sort(sorted);
        assertEquals(strings, sorted);
        // the defect: Instant.toString() drops a zero fraction, and "...31Z" then sorts after "...31.020Z"
        assertTrue(times.get(0).toString().compareTo(times.get(1).toString()) > 0);
    }
}
