package com.placewise.api.support;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * A stand-in for the code runner: a real HTTP server that "runs" a program by reading a marker in its
 * source, so the API's grading, limits and error handling are exercised without a sandbox.
 *
 * <p>Markers in the source: {@code PROGRAM:SUM} prints the sum of the numbers on standard input,
 * {@code PROGRAM:SUM_PADDED} does the same with trailing spaces and blank lines, {@code PROGRAM:WRONG}
 * prints 0, {@code PROGRAM:CRASH} exits with an error, {@code PROGRAM:LOOP} runs out of time and
 * {@code PROGRAM:NOCOMPILE} fails to compile. Anything else prints nothing.
 */
public final class PistonStub {

    /** DOWN closes the connection without answering, as a stopped runner would. */
    public enum Mode { OK, DOWN }

    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    public static final PistonStub SHARED = new PistonStub();

    private final HttpServer server;
    private volatile Mode mode = Mode.OK;
    private final AtomicInteger executions = new AtomicInteger();
    private final List<String> languages = new CopyOnWriteArrayList<>();
    private volatile String brokenLanguage;

    public PistonStub() {
        try {
            server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
            server.createContext("/api/v2/runtimes", exchange -> respond(exchange, "[]"));
            server.createContext("/api/v2/execute", this::execute);
            server.setExecutor(Executors.newCachedThreadPool());
            server.start();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    public String url() {
        return "http://127.0.0.1:" + server.getAddress().getPort();
    }

    public void reset() {
        mode = Mode.OK;
        brokenLanguage = null;
        executions.set(0);
        languages.clear();
    }

    /** Makes every program in this language (as the runner names it) fail to start, as an unloaded runtime does. */
    public void breakLanguage(String runtime) {
        this.brokenLanguage = runtime;
    }

    public void mode(Mode mode) {
        this.mode = mode;
    }

    /** How many programs were run since the last reset, not counting the readiness probes. */
    public int executions() {
        return executions.get();
    }

    /** The language of every program run since the last reset, as the runner names them. */
    public List<String> languages() {
        return List.copyOf(languages);
    }

    private void execute(HttpExchange exchange) throws IOException {
        if (mode == Mode.DOWN) {
            exchange.close();
            return;
        }
        JsonNode request = MAPPER.readTree(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
        languages.add(request.path("language").asString());
        String source = request.path("files").get(0).path("content").asString();
        // the runner's own readiness probes are not student programs, so they are not counted
        if (!source.contains("\"ready\"")) {
            executions.incrementAndGet();
        }
        String stdin = request.path("stdin").asString("");

        ObjectNode response = MAPPER.createObjectNode();
        ObjectNode run = response.putObject("run");
        run.putNull("signal");
        run.put("stderr", "");
        run.put("wall_time", 12);
        if (request.path("language").asString().equals(brokenLanguage)) {
            run.put("code", 1).put("stdout", "").put("stderr", "runtime not loaded").put("status", "RE");
        } else if (source.contains("PROGRAM:NOCOMPILE")) {
            response.putObject("compile").put("code", 1).put("stderr", "error: nope");
            run.put("code", 1).put("stdout", "").put("status", "RE");
        } else if (source.contains("PROGRAM:LOOP")) {
            run.putNull("code");
            run.put("stdout", "").put("status", "TO");
        } else if (source.contains("PROGRAM:CRASH")) {
            run.put("code", 1).put("stdout", "").put("stderr", "boom").put("status", "RE");
        } else {
            run.put("code", 0).putNull("status");
            run.put("stdout", output(source, stdin));
        }
        respond(exchange, MAPPER.writeValueAsString(response));
    }

    private static String output(String source, String stdin) {
        long sum = 0;
        for (String token : stdin.trim().split("\\s+")) {
            if (!token.isEmpty()) {
                sum += Long.parseLong(token);
            }
        }
        if (source.contains("PROGRAM:SUM_PADDED")) {
            return sum + "   \n\n\n";
        }
        if (source.contains("PROGRAM:SUM")) {
            return sum + "\n";
        }
        if (source.contains("PROGRAM:WRONG")) {
            return "0\n";
        }
        // the runner's readiness probe: a tiny program that prints "ready"
        return source.contains("\"ready\"") ? "ready\n" : "";
    }

    private static void respond(HttpExchange exchange, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json");
        exchange.sendResponseHeaders(200, bytes.length);
        exchange.getResponseBody().write(bytes);
        exchange.close();
    }
}
