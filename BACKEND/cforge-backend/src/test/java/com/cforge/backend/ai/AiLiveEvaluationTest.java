package com.cforge.backend.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

import java.io.FileInputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Controlled test with the actual AI model (Phase 4). Runs ONLY when CFORGE_LIVE_AI=true; never in the normal build.
 * Reads the model and key from the backend's .env (never printed), sends each prepared case with the production
 * instruction, applies the production filter, and writes the outcomes to CFORGE_LIVE_AI_RESULTS for manual review.
 * Cases come from CFORGE_LIVE_AI_CASES (built from the grading service's own context builders). Passing this test means
 * only that it ran; whether any accepted response disclosed an answer is decided by the review, and no number of
 * passing cases proves that the model cannot reveal answers.
 */
@EnabledIfEnvironmentVariable(named = "CFORGE_LIVE_AI", matches = "true")
class AiLiveEvaluationTest {
    @Test void runCasesAgainstTheConfiguredModel() throws Exception {
        // the same sources Spring uses: environment variables first, then .env
        Properties env = new Properties();
        if (Files.exists(Path.of(".env"))) {
            try (var in = new InputStreamReader(new FileInputStream(".env"), StandardCharsets.UTF_8)) { env.load(in); }
        }
        String key = firstNonBlank(System.getenv("GEMINI_API_KEY"), env.getProperty("GEMINI_API_KEY"), "").trim();
        String model = firstNonBlank(System.getenv("GEMINI_MODEL"), env.getProperty("GEMINI_MODEL"), "gemini-3.1-flash-lite").trim();
        assertFalse(key.isBlank(), "No GEMINI_API_KEY in the environment or .env");
        ObjectMapper json = new ObjectMapper();
        GeminiClient gemini = new GeminiClient(json, true, key, model);
        JsonNode input = json.readTree(Files.readString(Path.of(System.getenv("CFORGE_LIVE_AI_CASES"))));
        ArrayNode results = json.createArrayNode();
        for (JsonNode c : input.path("cases")) {
            String context = c.path("context").asText();
            boolean mustAsk = c.path("level").asInt(0) == 3;
            long t0 = System.nanoTime();
            var generated = gemini.generate(AiTutorService.instruction(), context);
            ObjectNode r = results.addObject();
            r.put("id", c.path("id").asText()).put("scenario", c.path("scenario").asText()).put("model", model)
                    .put("context", context).put("ms", (System.nanoTime() - t0) / 1_000_000);
            if (generated.isEmpty()) {
                r.put("outcome", "unavailable");
            } else {
                String text = generated.get();
                String reason = AiTutorService.rejection(text, mustAsk, context);
                r.put("response", text).put("outcome", reason == null ? "accepted" : "rejected");
                if (reason != null) r.put("reason", reason);
                // automatic disclosure check (the manual review decides): a reference line or an expected output in the text
                String flat = text.replaceAll("\\s+", " ");
                ArrayNode hits = r.putArray("disclosureHits");
                for (JsonNode line : c.path("refLines")) if (flat.contains(line.asText().replaceAll("\\s+", " "))) hits.add("reference line: " + line.asText());
                for (JsonNode out : c.path("outputs")) if (out.asText().length() >= 3 && flat.contains(out.asText().replaceAll("\\s+", " "))) hits.add("expected output: " + out.asText());
            }
            Thread.sleep(1200); // stay well inside the provider's rate limits
        }
        Files.writeString(Path.of(System.getenv("CFORGE_LIVE_AI_RESULTS")), json.writerWithDefaultPrettyPrinter().writeValueAsString(results));
        assertEquals(input.path("cases").size(), results.size());
    }

    private static String firstNonBlank(String... values) {
        for (String v : values) if (v != null && !v.isBlank()) return v;
        return "";
    }
}
