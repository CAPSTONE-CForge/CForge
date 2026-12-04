package com.cforge.backend.auth;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import static org.junit.jupiter.api.Assertions.*;

/** B6-20: the base of mailed links. HTTPS or localhost always; plain http on a private IPv4 address only when the
 *  test-only switch is on; host names and public addresses always need HTTPS. */
class LinkBaseTest {
    @ParameterizedTest
    @ValueSource(strings = {"https://cforge.example.edu", "http://localhost:5173", "http://127.0.0.1:5173/", "http://[::1]:5173"})
    void acceptedWithoutTheSwitch(String url) {
        assertEquals(url.replaceAll("/+$", ""), VerificationService.checkLinkBase(url, false));
    }

    @ParameterizedTest
    @ValueSource(strings = {"http://192.168.1.23:5173", "http://10.0.0.5:5173", "http://172.16.4.2:5173", "http://172.31.255.1:5173"})
    void privateHttpNeedsTheSwitch(String url) {
        assertThrows(IllegalArgumentException.class, () -> VerificationService.checkLinkBase(url, false));
        assertEquals(url, VerificationService.checkLinkBase(url, true));
    }

    @ParameterizedTest
    @ValueSource(strings = {"http://8.8.8.8:5173", "http://172.32.0.1:5173", "http://192.169.1.1:5173", "http://cforge.example.edu",
            "http://192.168.1.300:5173", "http://192.168.1.23.nip.io:5173"})
    void publicOrNamedHttpIsRefusedEvenWithTheSwitch(String url) {
        assertThrows(IllegalArgumentException.class, () -> VerificationService.checkLinkBase(url, true));
    }

    @Test
    void malformedBasesAreRefused() {
        assertThrows(IllegalArgumentException.class, () -> VerificationService.checkLinkBase("ftp://192.168.1.2", true));
        assertThrows(IllegalArgumentException.class, () -> VerificationService.checkLinkBase("http://192.168.1.2/?x=1", true));
        assertThrows(IllegalArgumentException.class, () -> VerificationService.checkLinkBase("http://user@192.168.1.2", true));
    }
}
