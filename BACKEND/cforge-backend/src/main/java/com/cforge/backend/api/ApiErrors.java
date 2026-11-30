package com.cforge.backend.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class ApiErrors {
    private static final Logger log = LoggerFactory.getLogger(ApiErrors.class);
    private final ObjectMapper json;

    public ApiErrors(ObjectMapper json) {
        this.json = json;
    }

    @ExceptionHandler(ApiFailure.class)
    public ResponseEntity<ObjectNode> handle(ApiFailure failure) {
        ObjectNode body = json.createObjectNode();
        ObjectNode error = body.putObject("error");
        error.put("code", failure.code());
        error.put("message", failure.getMessage());
        if (failure.details() != null && !failure.details().isMissingNode()) {
            error.set("details", failure.details());
        }
        var response = ResponseEntity.status(failure.status());
        if (failure.status() == 429 && failure.details() != null) {
            response.header("Retry-After", failure.details().path("retryAfterSec").asText("60"));
        }
        return response.body(body);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ObjectNode> malformed() {
        return handle(new ApiFailure(400, "BAD_REQUEST", "Invalid JSON request."));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ObjectNode> unexpected(Exception failure) {
        log.error("Request failed: {}", failure.getClass().getSimpleName());
        return handle(new ApiFailure(500, "INTERNAL", "The server could not complete the request."));
    }
}
