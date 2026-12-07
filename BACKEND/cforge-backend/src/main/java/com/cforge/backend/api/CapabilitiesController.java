package com.cforge.backend.api;

import com.cforge.backend.ai.GeminiClient;
import com.cforge.backend.ai.GeminiSpeechService;
import org.springframework.http.ResponseEntity;
import org.springframework.http.MediaType;
import org.springframework.http.CacheControl;
import com.cforge.backend.auth.AuthService;
import com.cforge.backend.formal.FormalAssessmentService;
import com.cforge.backend.grading.GradingClient;
import com.cforge.backend.progress.LearningService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Semaphore;

@RestController
@RequestMapping("/api/v1")
public class CapabilitiesController {
    private final AuthService auth;
    private final GeminiClient gemini;
    private final GeminiSpeechService speech;
    private final FormalAssessmentService formal;
    private final LearningService learning;
    private final GradingClient grading;
    private final ObjectMapper json;
    private final boolean visualizationEnabled;
    private final Semaphore concurrent = new Semaphore(1);
    private final Map<UUID, Integer> counts = new HashMap<>();
    private long minute = -1;
    private int total;

    public CapabilitiesController(AuthService auth, GeminiClient gemini, GeminiSpeechService speech, FormalAssessmentService formal,
                                  LearningService learning, GradingClient grading, ObjectMapper json,
                                  @Value("${cforge.features.visualization-enabled:false}") boolean visualizationEnabled) {
        this.auth = auth;
        this.gemini = gemini;
        this.speech = speech;
        this.formal = formal;
        this.learning = learning;
        this.grading = grading;
        this.json = json;
        this.visualizationEnabled = visualizationEnabled;
    }

    @GetMapping("/capabilities")
    public Map<String, Boolean> capabilities(HttpServletRequest request) {
        auth.requireVerified(request.getHeader("Authorization"));
        return Map.of("tutorAi", gemini.enabled(), "voice", speech.enabled(), "serverVisualization", visualizationEnabled);
    }

    private ApiFailure busy(long seconds) {
        return new ApiFailure(429, "RATE_LIMITED", "The visualizer is busy. Try again shortly.",
                json.createObjectNode().put("retryAfterSec", seconds));
    }

    private synchronized void admit(UUID student) {
        long now = System.currentTimeMillis() / 1000;
        if (minute != now / 60) { minute = now / 60; total = 0; counts.clear(); }
        if (total >= 24 || counts.getOrDefault(student, 0) >= 6) throw busy(60 - now % 60);
        total++;
        counts.merge(student, 1, Integer::sum);
    }

    @PostMapping("/visualize")
    public JsonNode visualize(HttpServletRequest request, @RequestBody JsonNode input) {
        UUID id = auth.requireVerified(request.getHeader("Authorization")).studentId();
        formal.assertNoActiveSession(id, "visualization");
        if (!visualizationEnabled) throw new ApiFailure(404, "NOT_FOUND", "Server visualization is not enabled.");
        RequestValues.object(input);
        String activity = RequestValues.text(input, "activityId", 100);
        String code = RequestValues.text(input, "code", 20000);
        String stdin = input.has("input") ? RequestValues.text(input, "input", 4000) : "";
        if (activity.isBlank() || code.isBlank()) throw ApiFailure.validation("Provide activity and code.");
        admit(id);
        if (!concurrent.tryAcquire()) throw busy(2);
        try {
            var body = json.createObjectNode();
            body.putObject("request").put("activityId", activity).put("code", code).put("input", stdin);
            body.set("events", learning.events(id));
            return grading.call("/visualize", body);
        } finally { concurrent.release(); }
    }

    @PostMapping("/voice/speak")
    public ResponseEntity<byte[]> speak(HttpServletRequest request, @RequestBody JsonNode input) {
        UUID id = auth.requireVerified(request.getHeader("Authorization")).studentId();
        formal.assertNoActiveSession(id, "voice");
        if (!speech.enabled()) throw new ApiFailure(404, "NOT_FOUND", "Server voice is not enabled.");
        RequestValues.object(input);
        String text = RequestValues.text(input, "text", 1000);
        if (input.has("speed") && !input.path("speed").isNumber()) throw ApiFailure.validation("Invalid speech speed.");
        double speed = input.path("speed").asDouble(1.0);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType("audio/wav"))
                .cacheControl(CacheControl.noStore()).body(speech.speak(id, text, speed));
    }
}
