package com.cforge.backend.grading;

import com.cforge.backend.api.ApiFailure;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.net.http.HttpClient;
import java.time.Duration;

@Component
public class GradingClient {
    private final RestClient client;
    private final ObjectMapper json;

    public GradingClient(ObjectMapper json, @Value("${cforge.grading-url}") String url,
                         @Value("${cforge.grading-secret}") String secret) {
        if (secret.length() < 32 || secret.startsWith("REPLACE_")) {
            throw new IllegalArgumentException("Configure a random grading secret of at least 32 characters.");
        }
        this.json = json;
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(3)).build());
        factory.setReadTimeout(Duration.ofSeconds(30));
        this.client = RestClient.builder().baseUrl(url).requestFactory(factory)
                .defaultHeader("X-Grading-Secret", secret).build();
    }

    public JsonNode call(String path, JsonNode input) {
        return client.post().uri(path).contentType(MediaType.APPLICATION_JSON).body(input)
                .exchange((request, response) -> {
                    JsonNode body = json.readTree(response.getBody());
                    int status = response.getStatusCode().value();
                    if (status >= 400) {
                        if (status == 401 || status >= 500) {
                            throw new ApiFailure(500, "INTERNAL", "The grading service is unavailable.");
                        }
                        JsonNode error = body.path("error");
                        throw new ApiFailure(status, error.path("code").asText("INTERNAL"),
                                error.path("message").asText("Grading request failed."), error.path("details"));
                    }
                    return body;
                });
    }
}
