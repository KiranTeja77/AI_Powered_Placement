package com.placewise.api.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * A stand-in for the resume-analysis service: a real HTTP server on a random port, so timeouts,
 * dropped connections and error statuses behave as they would against the real thing.
 *
 * <p>/analyze answers with a response generated once by the real analyzer for sample-resume.txt.
 * /revise applies the edits it is given to that same analysis, the way the real service does, and
 * builds a small deterministic score and suggestion so a test can tell the edit was applied.
 */
public final class AiStub implements AutoCloseable {

    /** REJECT makes /revise answer 422, as the real service does for edits that do not fit. */
    public enum Mode { OK, SLOW, ERROR_500, DROP, GARBAGE, REJECT }

    // Declared before SHARED: the constructor uses it.
    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    /** One server for the whole test JVM; tests call {@link #reset()} before they run. */
    public static final AiStub SHARED = new AiStub();

    private final HttpServer server;
    private final String analyzeResponse;
    private final JsonNode analysis;
    private volatile Mode mode = Mode.OK;
    /** What /health reports as the engine version; the canned analysis says 1.0.0. */
    private volatile String engineVersion = "1.0.0";
    private final List<String> analyzeRequests = new CopyOnWriteArrayList<>();
    private final List<String> reviseRequests = new CopyOnWriteArrayList<>();
    private final List<String> jdMatchRequests = new CopyOnWriteArrayList<>();
    private final List<String> adviceRequests = new CopyOnWriteArrayList<>();
    private final List<String> notesRequests = new CopyOnWriteArrayList<>();
    /** The status /roadmap-notes answers with: ok, rate_limited, unavailable. */
    private volatile String notesStatus = "ok";
    /** Whether /health says career advice is available, and the status /recommend-roles answers with. */
    private volatile boolean llmEnabled = false;
    private volatile String adviceStatus = "ok";
    /** The bytes the API sent to /extract, one entry per call, and an optional refusal to answer with. */
    private final List<byte[]> extractRequests = new CopyOnWriteArrayList<>();
    private volatile String[] extractRefusal;

    public AiStub() {
        try {
            analyzeResponse = readResource("/ai/analyze-backend.json");
            analysis = MAPPER.readTree(analyzeResponse);
            server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
            server.createContext("/health", exchange -> {
                if (mode == Mode.DROP) {
                    exchange.close();
                    return;
                }
                respond(exchange, 200, "{\"status\":\"ok\",\"engine_version\":\"" + engineVersion
                        + "\",\"llm_enabled\":" + llmEnabled + "}");
            });
            server.createContext("/analyze", exchange -> handle(exchange, true));
            server.createContext("/revise", exchange -> handle(exchange, false));
            // Several requests at once: a deliberately slow one must not block the next test's.
            server.createContext("/jd-match", this::handleJdMatch);
            server.createContext("/recommend-roles", this::handleAdvice);
            server.createContext("/roadmap-notes", this::handleNotes);
            server.createContext("/extract", this::handleExtract);
            server.setExecutor(Executors.newCachedThreadPool());
            server.start();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    public String url() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    public void mode(Mode mode) {
        this.mode = mode;
    }

    /** Makes /health report another engine version, as after the analyzer was upgraded. */
    public void engineVersion(String version) {
        this.engineVersion = version;
    }

    public void reset() {
        mode = Mode.OK;
        engineVersion = "1.0.0";
        analyzeRequests.clear();
        reviseRequests.clear();
        jdMatchRequests.clear();
        adviceRequests.clear();
        notesRequests.clear();
        notesStatus = "ok";
        llmEnabled = false;
        adviceStatus = "ok";
        extractRequests.clear();
        extractRefusal = null;
    }

    /** The files the API sent to /extract. */
    public List<byte[]> extractRequests() {
        return new ArrayList<>(extractRequests);
    }

    /** Makes /extract refuse the file the way the real service does: a status, a code and a sentence. */
    public void refuseExtract(int status, String code, String message) {
        this.extractRefusal = new String[] {String.valueOf(status), code, message};
    }

    /** Turns career advice on in /health, as when the analyzer has a model key. */
    public void llmEnabled(boolean enabled) {
        this.llmEnabled = enabled;
    }

    /** The status /recommend-roles answers with: ok, rate_limited, unavailable. */
    public void adviceStatus(String status) {
        this.adviceStatus = status;
    }

    /** The status /roadmap-notes answers with: ok, rate_limited, unavailable. */
    public void notesStatus(String status) {
        this.notesStatus = status;
    }

    /** The JSON bodies the API sent to /roadmap-notes. */
    public List<String> notesRequests() {
        return new ArrayList<>(notesRequests);
    }

    /** The JSON bodies the API sent to /recommend-roles. */
    public List<String> adviceRequests() {
        return new ArrayList<>(adviceRequests);
    }

    /** The JSON bodies the API sent to /jd-match. */
    public List<String> jdMatchRequests() {
        return new ArrayList<>(jdMatchRequests);
    }

    /** The JSON bodies the API sent to /analyze and /revise. */
    public List<String> analyzeRequests() {
        return new ArrayList<>(analyzeRequests);
    }

    public List<String> reviseRequests() {
        return new ArrayList<>(reviseRequests);
    }

    public static String sampleResume() {
        return readResource("/ai/sample-resume.txt");
    }

    /**
     * /jd-match answers with one canned match: python applied, sql listed, docker missing (all
     * must-haves) and aws missing (nice to have), for a resume that also has java.
     */
    private void handleJdMatch(HttpExchange exchange) throws IOException {
        jdMatchRequests.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
        switch (mode) {
            case DROP -> exchange.close();
            case ERROR_500 -> respond(exchange, 500, "{\"detail\":\"The analysis could not be completed.\"}");
            default -> respond(exchange, 200, readResource("/ai/jd-match.json"));
        }
    }

    /** /extract answers with the sample resume as the text read from the file. */
    private void handleExtract(HttpExchange exchange) throws IOException {
        extractRequests.add(exchange.getRequestBody().readAllBytes());
        String[] refusal = extractRefusal;
        if (mode == Mode.DROP) {
            exchange.close();
        } else if (mode == Mode.ERROR_500) {
            respond(exchange, 500, "{\"detail\":\"The analysis could not be completed.\"}");
        } else if (refusal != null) {
            ObjectNode error = MAPPER.createObjectNode();
            error.put("code", refusal[1]);
            error.put("message", refusal[2]);
            respond(exchange, Integer.parseInt(refusal[0]), MAPPER.writeValueAsString(error));
        } else {
            String text = sampleResume();
            ObjectNode body = MAPPER.createObjectNode();
            body.put("text", text);
            body.put("file_type", "pdf");
            body.put("method", "ocr");
            body.put("page_count", 1);
            body.put("ocr_confidence", 72.5);
            ObjectNode page = body.putArray("pages").addObject();
            page.put("page", 1).put("method", "ocr").put("characters", text.length()).put("confidence", 72.5);
            page.putNull("note");
            ObjectNode low = body.putArray("low_confidence_lines").addObject();
            low.put("page", 1).put("text", text.lines().findFirst().orElse("")).put("confidence", 41.0);
            respond(exchange, 200, MAPPER.writeValueAsString(body));
        }
    }

    /** One canned, already-checked answer: a summary and a tip for week 1. */
    private void handleNotes(HttpExchange exchange) throws IOException {
        notesRequests.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
        switch (mode) {
            case DROP -> exchange.close();
            case ERROR_500 -> respond(exchange, 500, "{\"detail\":\"The analysis could not be completed.\"}");
            default -> respond(exchange, 200, "ok".equals(notesStatus)
                    ? "{\"status\":\"ok\",\"summary\":\"Start with the core gaps, then practise.\","
                            + "\"week_tips\":[{\"week\":1,\"tip\":\"Finish the first skill before the practice.\"}],"
                            + "\"dropped\":1,\"drop_reasons\":{\"tip_unknown_task\":1},"
                            + "\"provider\":\"Gemini\",\"model\":\"gemini-test\"}"
                    : "{\"status\":\"" + notesStatus + "\",\"week_tips\":[],\"dropped\":0,"
                            + "\"provider\":\"Gemini\",\"model\":\"gemini-test\"}");
        }
    }

    private void handleAdvice(HttpExchange exchange) throws IOException {
        adviceRequests.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
        switch (mode) {
            case DROP -> exchange.close();
            case ERROR_500 -> respond(exchange, 500, "{\"detail\":\"The analysis could not be completed.\"}");
            default -> respond(exchange, 200, "ok".equals(adviceStatus) ? readResource("/ai/role-advice.json")
                    : "{\"status\":\"" + adviceStatus + "\",\"recommendations\":[],\"dropped\":0,"
                            + "\"provider\":\"Gemini\",\"model\":\"gemini-test\"}");
        }
    }

    private void handle(HttpExchange exchange, boolean analyze) throws IOException {
        String request = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        (analyze ? analyzeRequests : reviseRequests).add(request);
        // uvicorn cannot upgrade to HTTP/2 on a plain connection. A client that tries gets this,
        // so a regression to the JDK default (an h2c upgrade) fails the tests instead of production.
        if (exchange.getRequestHeaders().containsKey("Upgrade")) {
            respond(exchange, 426, "{\"detail\":\"HTTP/1.1 only\"}");
            return;
        }
        switch (mode) {
            case DROP -> exchange.close();
            case SLOW -> {
                sleep(1_500);
                respond(exchange, 200, analyze ? analyzeResponse : reviseResponse(request));
            }
            case ERROR_500 -> respond(exchange, 500, "{\"detail\":\"The analysis could not be completed.\"}");
            case GARBAGE -> respond(exchange, 200, "<html>not json</html>");
            case REJECT -> {
                if (analyze) {
                    respond(exchange, 200, analyzeResponse);
                } else {
                    respond(exchange, 422, "{\"detail\":[{\"type\":\"invalid_edit\"}]}");
                }
            }
            case OK -> respond(exchange, 200, analyze ? analyzeResponse : reviseResponse(request));
        }
    }

    /**
     * Applies the edits to the canned analysis: found skills minus the removed ones, plus the
     * confirmed possible matches, plus the added skills. The score is 10 per skill (at most 100)
     * and the single suggestion names the number of skills, so tests can see the edit applied.
     */
    private String reviseResponse(String request) {
        JsonNode body = MAPPER.readTree(request);
        List<String> removed = strings(body.get("removed_skill_ids"));
        List<String> confirmed = strings(body.get("confirmed_skill_ids"));
        List<String> added = strings(body.get("added_skill_ids"));

        Map<String, ObjectNode> effective = new LinkedHashMap<>();
        for (JsonNode skill : analysis.get("skills")) {
            String id = skill.get("id").asString();
            boolean detected = "detected".equals(skill.get("status").asString());
            boolean keep = detected ? !removed.contains(id) : confirmed.contains(id);
            if (keep) {
                effective.put(id, skillNode(skill, detected ? "detected" : "confirmed"));
            }
        }
        for (String id : added) {
            ObjectNode node = MAPPER.createObjectNode();
            node.put("id", id).put("name", id).put("category", "Added").put("strength", 0.5)
                    .put("grade", "listed").put("source", "added");
            effective.put(id, node);
        }

        ArrayNode roles = MAPPER.createArrayNode();
        List<String> targets = strings(body.get("target_roles"));
        if (targets.isEmpty()) {
            targets.add("backend-developer");
        }
        double score = Math.min(100.0, effective.size() * 10.0);
        for (String slug : targets) {
            ObjectNode role = roles.addObject();
            role.put("role_id", slug).put("name", slug).put("score", score).put("earned", score).put("maximum", 100.0);
            role.putArray("by_importance").addObject().put("importance", "core").put("weight", 3)
                    .put("matched", effective.size()).put("partial", 0).put("possible", 0).put("missing", 0)
                    .put("earned", score).put("maximum", 100.0);
            ArrayNode items = role.putArray("items");
            for (ObjectNode skill : effective.values()) {
                double strength = skill.get("strength").asDouble();
                items.addObject().put("skill_id", skill.get("id").asString()).put("name", skill.get("name").asString())
                        .put("importance", "core").put("weight", 3).put("status", strength >= 1.0 ? "matched" : "partial")
                        .put("strength", strength).put("points", 3 * strength);
            }
        }

        ObjectNode out = MAPPER.createObjectNode();
        ArrayNode skills = out.putArray("skills");
        effective.values().forEach(skills::add);
        out.set("roles", roles);
        // Best fit follows the edit the same way the readiness does, so a test can see it was rebuilt.
        ObjectNode fit = out.putArray("best_fit").addObject();
        fit.put("role_id", "backend-developer").put("name", "Backend Developer").put("group", "technical")
                .put("score", score).put("core_total", 6);
        fit.putArray("matched_core");
        ObjectNode suggestion = out.putArray("suggestions").addObject();
        suggestion.put("id", "stub-edited").put("kind", "evidence").put("priority", "medium")
                .put("message", "Stub suggestion for " + effective.size() + " skills")
                .put("reason", "Rebuilt after your edits").putArray("skills");
        return out.toString();
    }

    private static ObjectNode skillNode(JsonNode skill, String source) {
        ObjectNode node = MAPPER.createObjectNode();
        node.put("id", skill.get("id").asString()).put("name", skill.get("name").asString())
                .put("category", skill.get("category").asString()).put("strength", skill.get("strength").asDouble())
                .put("grade", skill.get("grade").asString()).put("source", source);
        return node;
    }

    private static List<String> strings(JsonNode array) {
        List<String> out = new ArrayList<>();
        if (array != null) {
            array.forEach(n -> out.add(n.asString()));
        }
        return out;
    }

    private static void respond(HttpExchange exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, bytes.length);
        exchange.getResponseBody().write(bytes);
        exchange.close();
    }

    private static void sleep(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private static String readResource(String path) {
        try (InputStream in = AiStub.class.getResourceAsStream(path)) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @Override
    public void close() {
        server.stop(0);
    }
}
