package com.cforge.backend.api;

import com.cforge.backend.ai.GeminiClient;
import com.cforge.backend.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class CapabilitiesController {
    private final AuthService auth;
    private final GeminiClient gemini;

    public CapabilitiesController(AuthService auth, GeminiClient gemini) {
        this.auth = auth;
        this.gemini = gemini;
    }

    @GetMapping("/capabilities")
    public Map<String, Boolean> capabilities(HttpServletRequest request) {
        auth.requireVerified(request.getHeader("Authorization"));
        return Map.of("tutorAi", gemini.enabled(), "voice", false, "serverVisualization", false);
    }
}
