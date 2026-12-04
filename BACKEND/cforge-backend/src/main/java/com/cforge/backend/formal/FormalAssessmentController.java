package com.cforge.backend.formal;

import com.cforge.backend.auth.AuthService;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/** Formal Assessment Mode endpoints for the student. Session authorization happens outside the application. */
@RestController
@RequestMapping("/api/v1/formal")
public class FormalAssessmentController {
    private final AuthService auth;
    private final FormalAssessmentService formal;

    public FormalAssessmentController(AuthService auth, FormalAssessmentService formal) {
        this.auth = auth;
        this.formal = formal;
    }

    private UUID student(HttpServletRequest request) {
        return auth.requireVerified(request.getHeader("Authorization")).studentId();
    }

    @GetMapping("/session")
    public JsonNode session(HttpServletRequest request) { return formal.session(student(request)); }

    @PostMapping("/session/start")
    public JsonNode start(HttpServletRequest request) { return formal.start(student(request)); }

    @GetMapping("/tasks")
    public JsonNode tasks(HttpServletRequest request) { return formal.tasks(student(request)); }

    @PostMapping("/submissions")
    public JsonNode submit(HttpServletRequest request, @RequestBody JsonNode input) { return formal.submit(student(request), input); }

    @PostMapping("/session/finish")
    public JsonNode finish(HttpServletRequest request) { return formal.finish(student(request)); }
}
