package com.cforge.backend.api;

import com.fasterxml.jackson.databind.JsonNode;

public class ApiFailure extends RuntimeException {
    private final int status;
    private final String code;
    private final JsonNode details;

    public ApiFailure(int status, String code, String message) {
        this(status, code, message, null);
    }

    public ApiFailure(int status, String code, String message, JsonNode details) {
        super(message);
        this.status = status;
        this.code = code;
        this.details = details;
    }

    public int status() { return status; }
    public String code() { return code; }
    public JsonNode details() { return details; }

    public static ApiFailure validation(String message) {
        return new ApiFailure(422, "VALIDATION", message);
    }

    public static ApiFailure unauthorized() {
        return new ApiFailure(401, "UNAUTHORIZED", "Please sign in again.");
    }
}
