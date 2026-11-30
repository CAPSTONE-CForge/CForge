package com.cforge.backend.api;

import com.cforge.backend.auth.AuthService;
import com.cforge.backend.auth.PasswordResetService;
import com.cforge.backend.auth.VerificationService;
import com.cforge.backend.progress.LearningService;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class CForgeController {
    private final AuthService auth;
    private final LearningService learning;
    private final VerificationService verification;
    private final PasswordResetService passwords;

    public CForgeController(AuthService auth, LearningService learning, VerificationService verification, PasswordResetService passwords) {
        this.auth = auth;
        this.learning = learning;
        this.verification = verification;
        this.passwords = passwords;
    }

    private UUID student(HttpServletRequest request) {
        return auth.requireVerified(request.getHeader("Authorization")).studentId();
    }

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    public JsonNode register(@RequestBody JsonNode input) {
        return auth.register(input);
    }

    @PostMapping("/auth/login")
    public JsonNode login(@RequestBody JsonNode input) {
        return auth.login(input);
    }

    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletRequest request) {
        auth.logout(request.getHeader("Authorization"));
    }

    @GetMapping("/auth/me")
    public JsonNode me(HttpServletRequest request) {
        return auth.loadStudent(auth.require(request.getHeader("Authorization")).studentId());
    }

    private UUID pendingStudent(HttpServletRequest request) {
        return auth.require(request.getHeader("Authorization")).studentId();
    }

    @PostMapping("/auth/verification/resend")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resend(HttpServletRequest request, @RequestBody JsonNode input) {
        verification.resend(pendingStudent(request), input);
    }

    @PostMapping("/auth/verify-email")
    public JsonNode verifyEmail(@RequestBody JsonNode input) {
        return auth.verifyEmail(input);
    }

    @GetMapping("/auth/verification-status")
    public JsonNode verificationStatus(HttpServletRequest request) {
        return verification.status(pendingStudent(request));
    }

    @PutMapping("/auth/pending-email")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changeEmail(HttpServletRequest request, @RequestBody JsonNode input) {
        verification.changeEmail(pendingStudent(request), input);
    }

    @PostMapping("/auth/password/forgot")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void forgotPassword(@RequestBody JsonNode input) {
        passwords.forgot(input);
    }

    @PostMapping("/auth/password/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetPassword(@RequestBody JsonNode input) {
        passwords.reset(input);
    }

    @PatchMapping("/me")
    public JsonNode updateName(HttpServletRequest request, @RequestBody JsonNode input) {
        return auth.updateName(request.getHeader("Authorization"), input);
    }

    @PutMapping("/auth/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(HttpServletRequest request, @RequestBody JsonNode input) {
        auth.changePassword(request.getHeader("Authorization"), input);
    }

    @GetMapping("/content/catalog")
    public JsonNode catalog(HttpServletRequest request) {
        student(request);
        return learning.catalog();
    }

    @GetMapping("/content/activities/{id}")
    public JsonNode activity(HttpServletRequest request, @PathVariable String id) {
        student(request);
        return learning.activity(id);
    }

    @GetMapping("/progress/events")
    public JsonNode events(HttpServletRequest request) {
        return learning.events(student(request));
    }

    @PostMapping("/progress/events")
    @ResponseStatus(HttpStatus.CREATED)
    public JsonNode append(HttpServletRequest request, @RequestBody JsonNode input) {
        return learning.appendClient(student(request), input);
    }

    @GetMapping("/progress/drafts")
    public JsonNode drafts(HttpServletRequest request) {
        return learning.drafts(student(request));
    }

    @PutMapping("/progress/drafts/{activityId}")
    public JsonNode saveDraft(HttpServletRequest request, @PathVariable String activityId, @RequestBody JsonNode input) {
        return learning.saveDraft(student(request), activityId, input);
    }

    @DeleteMapping("/progress")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reset(HttpServletRequest request) {
        learning.reset(student(request));
    }

    @GetMapping("/me/settings")
    public JsonNode settings(HttpServletRequest request) {
        return learning.settings(student(request));
    }

    @PutMapping("/me/settings")
    public JsonNode saveSettings(HttpServletRequest request, @RequestBody JsonNode input) {
        return learning.saveSettings(student(request), input);
    }

    @PostMapping("/evaluations")
    public org.springframework.http.ResponseEntity<JsonNode> evaluate(HttpServletRequest request, @RequestBody JsonNode input) {
        var result = learning.evaluate(student(request), input);
        return org.springframework.http.ResponseEntity.status(result.replay() ? 200 : 201).body(result.body());
    }

    @PostMapping("/evaluations/items")
    @ResponseStatus(HttpStatus.CREATED)
    public JsonNode evaluateItem(HttpServletRequest request, @RequestBody JsonNode input) {
        return learning.evaluateItem(student(request), input);
    }

    @PostMapping("/tutor/hints")
    public JsonNode hint(HttpServletRequest request, @RequestBody JsonNode input) {
        return learning.hint(student(request), input);
    }

    @PostMapping("/tutor/ask")
    public JsonNode ask(HttpServletRequest request, @RequestBody JsonNode input) {
        return learning.ask(student(request), input);
    }
}
