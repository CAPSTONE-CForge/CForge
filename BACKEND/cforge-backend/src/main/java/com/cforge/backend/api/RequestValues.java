package com.cforge.backend.api;

import com.fasterxml.jackson.databind.JsonNode;

public final class RequestValues {
    private RequestValues() {}

    public static String text(JsonNode node, String field, int max) {
        JsonNode value = node.path(field);
        if (!value.isTextual() || value.textValue().length() > max) {
            throw ApiFailure.validation("Invalid " + field + ".");
        }
        return value.textValue();
    }

    public static void object(JsonNode node) {
        if (!node.isObject()) {
            throw ApiFailure.validation("Expected a JSON object.");
        }
    }
}
