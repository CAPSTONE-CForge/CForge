package com.cforge.backend.api;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

/**
 * Timestamps sent to clients, always with three-digit milliseconds (2026-12-04T03:22:31.000Z).
 * Instant.toString() omits the fraction when it is zero ("...:31Z"), and the adaptive engine orders events by comparing
 * these strings: "...:31Z" sorts after "...:31.020Z", so an event stored at exactly .000 ms was replayed after later
 * events of the same second (Phase 6, PHASE6_BUG_FIXES.md B6-08). Event times are stored at millisecond precision.
 */
public final class Times {
    private static final DateTimeFormatter ISO_MILLIS = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC);

    private Times() {}

    public static String iso(Instant instant) {
        return ISO_MILLIS.format(instant);
    }
}
