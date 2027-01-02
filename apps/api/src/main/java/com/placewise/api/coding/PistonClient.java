package com.placewise.api.coding;

import com.placewise.api.common.AppProperties;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Sends one program to the self-hosted code runner (Piston) and reads back what happened. The
 * runner's own limits do the enforcing: a wall-clock limit per program, a memory limit, a cap on how
 * much it may print, and no network inside the sandbox. This class only states the limits.
 *
 * <p>Source code, test input and program output pass through here and are never logged, and neither
 * are error messages, which could contain them.
 */
@Component
public class PistonClient {

    /**
     * The longest wall-clock limit for one test: the largest base limit a problem may have (2 s) times
     * the largest language factor (Java, 2). The runner is configured to allow as much, and no more.
     */
    static final int MAX_RUN_TIMEOUT_MS = 4000;
    /** CPU time may run a little past wall time (a Java machine uses several threads to start). */
    static final int CPU_HEADROOM_MS = 1000;
    /** Compiling C++ is slower than running what it makes. */
    static final int COMPILE_TIMEOUT_MS = 10_000;
    /** 256 MB. */
    static final long MEMORY_LIMIT_BYTES = 256L * 1024 * 1024;

    private final RestClient client;
    private final JsonMapper json;

    PistonClient(AppProperties props, JsonMapper json) {
        this.json = json;
        Duration timeout = props.coding().requestTimeout();
        HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(3)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(timeout);
        this.client = RestClient.builder().baseUrl(props.coding().pistonUrl()).requestFactory(factory)
                .defaultHeader("Accept", MediaType.APPLICATION_JSON_VALUE).build();
    }

    /**
     * Runs {@code code} once with {@code stdin}, allowing {@code timeLimitMs} of wall-clock time: the
     * limit for this language, already scaled by {@link Language#limitMs(int)}. Throws
     * {@link RunnerUnavailableException} if the runner cannot be reached.
     */
    public RunOutcome run(Language language, String code, String stdin, int timeLimitMs) {
        Map<String, Object> body = request(language, code, stdin, timeLimitMs);
        String response;
        try {
            response = client.post().uri("/api/v2/execute").contentType(MediaType.APPLICATION_JSON).body(body)
                    .retrieve().body(String.class);
        } catch (RestClientException e) {
            throw new RunnerUnavailableException("The code runner did not answer", null);
        }
        return read(response);
    }

    /** The request sent to the runner, with the wall-clock limit capped at {@link #MAX_RUN_TIMEOUT_MS}. */
    static Map<String, Object> request(Language language, String code, String stdin, int timeLimitMs) {
        int limit = Math.min(timeLimitMs, MAX_RUN_TIMEOUT_MS);
        return Map.of(
                "language", language.runtime(),
                "version", language.version(),
                "files", List.of(Map.of("name", language.fileName(), "content", code)),
                "stdin", stdin,
                "run_timeout", limit,
                "run_cpu_time", limit + CPU_HEADROOM_MS,
                "compile_timeout", COMPILE_TIMEOUT_MS,
                "run_memory_limit", MEMORY_LIMIT_BYTES,
                "compile_memory_limit", MEMORY_LIMIT_BYTES);
    }

    /** True when the runner answers its runtime list. Used by the integration test and health checks. */
    public boolean reachable() {
        try {
            client.get().uri("/api/v2/runtimes").retrieve().body(String.class);
            return true;
        } catch (RestClientException e) {
            return false;
        }
    }

    RunOutcome read(String response) {
        JsonNode root;
        try {
            root = json.readTree(response);
        } catch (RuntimeException e) {
            throw new RunnerUnavailableException("The code runner sent something unreadable", null);
        }
        JsonNode compile = root.path("compile");
        JsonNode run = root.path("run");
        boolean compileFailed = compile.has("code") && !compile.path("code").isNull()
                && compile.path("code").asInt(0) != 0;
        if (compileFailed) {
            // A failed compile has no run to read.
            return new RunOutcome(true, false, false, null, "", "", 0);
        }
        if (run.isMissingNode() || run.isNull()) {
            // The runner refused the request (an unknown runtime, say): treat it as unavailable.
            throw new RunnerUnavailableException("The code runner refused the request", null);
        }
        String status = run.path("status").isNull() ? "" : run.path("status").asString("");
        boolean timedOut = "TO".equals(status);
        boolean outputLimit = "OL".equals(status);
        Integer exit = run.path("code").isNull() || run.path("code").isMissingNode() ? null
                : run.path("code").asInt();
        return new RunOutcome(compileFailed, timedOut, outputLimit, exit, text(run, "stdout"), text(run, "stderr"),
                run.path("wall_time").asInt(0));
    }

    private static String text(JsonNode node, String field) {
        JsonNode value = node.path(field);
        return value.isNull() || value.isMissingNode() ? "" : value.asString("");
    }
}
