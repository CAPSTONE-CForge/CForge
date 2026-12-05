package com.cforge.backend.admin;

import com.cforge.backend.api.ApiFailure;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {
    private final AdminService admin;

    public AdminController(AdminService admin) {
        this.admin = admin;
    }

    private UUID requireAdmin(HttpServletRequest request) {
        return admin.requireAdmin(request.getHeader("Authorization"));
    }

    private UUID studentId(String value) {
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException e) {
            throw ApiFailure.validation("Invalid student id.");
        }
    }

    @GetMapping("/overview")
    public JsonNode overview(HttpServletRequest request) {
        requireAdmin(request);
        return admin.overview();
    }

    @GetMapping("/students")
    public JsonNode students(HttpServletRequest request, @RequestParam(defaultValue = "") String q,
                            @RequestParam(defaultValue = "1") int page,
                            @RequestParam(defaultValue = "25") int pageSize) {
        requireAdmin(request);
        return admin.students(q, page, pageSize);
    }

    @GetMapping("/students/{id}")
    public JsonNode student(HttpServletRequest request, @PathVariable String id) {
        requireAdmin(request);
        return admin.student(studentId(id));
    }

    @GetMapping("/students/{id}/records")
    public JsonNode records(HttpServletRequest request, @PathVariable String id,
                            @RequestParam String kind, @RequestParam(defaultValue = "1") int page,
                            @RequestParam(defaultValue = "25") int pageSize) {
        requireAdmin(request);
        return admin.records(studentId(id), kind, page, pageSize);
    }

    @PutMapping("/students/{id}/disabled")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void setDisabled(HttpServletRequest request, @PathVariable String id, @RequestBody JsonNode input) {
        UUID actor = requireAdmin(request);
        if (!input.isObject() || !input.path("disabled").isBoolean()) {
            throw ApiFailure.validation("Expected a disabled boolean.");
        }
        admin.setDisabled(actor, studentId(id), input.path("disabled").asBoolean());
    }

    @DeleteMapping("/students/{id}/progress")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetProgress(HttpServletRequest request, @PathVariable String id) {
        admin.resetProgress(requireAdmin(request), studentId(id));
    }

    @DeleteMapping("/students/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteStudent(HttpServletRequest request, @PathVariable String id) {
        admin.deleteStudent(requireAdmin(request), studentId(id));
    }
}
