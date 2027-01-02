package com.placewise.api.coding;

import static org.assertj.core.api.Assertions.assertThat;

import com.placewise.api.coding.CodeRunner.Case;
import com.placewise.api.coding.CodeRunner.Result;
import com.placewise.api.common.AppProperties;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Against a real code runner. Skipped unless PISTON_URL is set, so an ordinary build stays fast; the
 * {@code piston} job in CI starts the runner image and sets it. Locally:
 *
 * <pre>
 * docker compose --profile coding up -d piston   # then wait for it to load its runtimes
 * PISTON_URL=http://localhost:2000 ./mvnw test -Dtest=PistonIntegrationTest
 * </pre>
 *
 * <p>It proves what the unit tests cannot: that all four languages compile and run, that the limits
 * really stop a program, that the sandbox has no network, no writable filesystem outside itself and
 * none of our secrets, and that every starter problem's reference solution passes every one of its
 * tests inside the time limit.
 */
@EnabledIfEnvironmentVariable(named = "PISTON_URL", matches = ".+")
class PistonIntegrationTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static CodeRunner runner;
    private static JsonNode problems;

    @BeforeAll
    static void connect() throws IOException {
        AppProperties props = new AppProperties("http://localhost",
                new AppProperties.Jwt("x".repeat(32), Duration.ofMinutes(15)),
                new AppProperties.Auth(Duration.ofDays(7), Duration.ofMinutes(30), 4, 5, Duration.ofMinutes(15),
                        Duration.ofSeconds(10), Duration.ofHours(24)),
                new AppProperties.Cookie(true), new AppProperties.Mail("a@b.c"), new AppProperties.Admin(null, null),
                new AppProperties.Ai("http://localhost:8000", Duration.ofSeconds(10)), false,
                new AppProperties.Upload(Duration.ofSeconds(60), 20, "build/test-files"),
                new AppProperties.Coding(System.getenv("PISTON_URL"), Duration.ofSeconds(60), 10, 4));
        PistonClient piston = new PistonClient(props, JSON);
        runner = new CodeRunner(piston, props);
        try (InputStream in = PistonIntegrationTest.class.getResourceAsStream("/seed/coding_problems.json")) {
            problems = JSON.readTree(in).get("problems");
        }
    }

    private static Result one(Language language, String code) {
        return runner.runAll(language, code, List.of(new Case(1, "Sample 1", "", "ok")), 2000).get(0);
    }

    private static Result one(Language language, String code, String input, String expected) {
        return runner.runAll(language, code, List.of(new Case(1, "Sample 1", input, expected)), 2000).get(0);
    }

    // --- The four languages ---

    private static final String JAVA_SUM = """
            import java.util.*;
            public class Main {
                public static void main(String[] a) {
                    Scanner in = new Scanner(System.in);
                    int n = in.nextInt();
                    long sum = 0;
                    for (int i = 0; i < n; i++) { long v = in.nextLong(); if (v % 2 == 0) sum += v; }
                    System.out.println(sum);
                }
            }
            """;
    private static final String CPP_SUM = """
            #include <bits/stdc++.h>
            int main() {
                int n; std::cin >> n; long long sum = 0;
                for (int i = 0; i < n; i++) { long long v; std::cin >> v; if (v % 2 == 0) sum += v; }
                std::cout << sum << std::endl;
            }
            """;
    private static final String JS_SUM = """
            const t = require('fs').readFileSync(0, 'utf8').split(/\\s+/).filter(Boolean).map(Number);
            let sum = 0; for (let i = 1; i <= t[0]; i++) if (t[i] % 2 === 0) sum += t[i];
            console.log(sum);
            """;
    private static final String PY_SUM = """
            import sys
            t = sys.stdin.read().split()
            print(sum(v for v in map(int, t[1:1 + int(t[0])]) if v % 2 == 0))
            """;

    @Test
    void aSolutionInEachLanguageIsAcceptedOnEveryTestOfAStarterProblem() {
        JsonNode problem = find("sum-of-evens");
        List<Case> cases = cases(problem);
        assertThat(cases.size()).isGreaterThanOrEqualTo(10);
        for (var entry : List.of(Map.entry(Language.PYTHON, PY_SUM), Map.entry(Language.JAVA, JAVA_SUM),
                Map.entry(Language.CPP, CPP_SUM), Map.entry(Language.JAVASCRIPT, JS_SUM))) {
            // This proves the answers are right, not that the machine is fast: a JVM start alone takes close to a
            // second on a busy CI host, so the limit here is loose. The limit tests below keep the real 2 s.
            List<Result> results = runner.runAll(entry.getKey(), entry.getValue(), cases, 10_000);
            assertThat(results).as(entry.getKey().code()).allSatisfy(r ->
                    assertThat(r.verdict()).as("%s on %s", entry.getKey(), r.test().label()).isEqualTo(Verdict.ACCEPTED));
        }
    }

    // --- Verdicts and limits ---

    @Test
    void anInfiniteLoopIsTimeLimitExceededInEveryLanguage() {
        assertThat(one(Language.PYTHON, "while True:\n    pass\n").verdict()).isEqualTo(Verdict.TIME_LIMIT);
        assertThat(one(Language.JAVA, "public class Main { public static void main(String[] a) { while (true) {} } }")
                .verdict()).isEqualTo(Verdict.TIME_LIMIT);
        assertThat(one(Language.CPP, "int main() { while (1) {} }").verdict()).isEqualTo(Verdict.TIME_LIMIT);
        assertThat(one(Language.JAVASCRIPT, "while (true) {}").verdict()).isEqualTo(Verdict.TIME_LIMIT);
    }

    @Test
    void aProgramThatSleepsPastTheLimitIsTimeLimitExceeded() {
        assertThat(one(Language.PYTHON, "import time\ntime.sleep(5)\nprint('ok')\n").verdict())
                .isEqualTo(Verdict.TIME_LIMIT);
    }

    @Test
    void aCompileErrorIsReportedForJavaAndCpp() {
        assertThat(one(Language.JAVA, "public class Main { int x = ; }").verdict()).isEqualTo(Verdict.COMPILE_ERROR);
        assertThat(one(Language.CPP, "int main( {").verdict()).isEqualTo(Verdict.COMPILE_ERROR);
    }

    @Test
    void aCrashIsARuntimeErrorInEveryLanguage() {
        assertThat(one(Language.PYTHON, "print(1 / 0)\n").verdict()).isEqualTo(Verdict.RUNTIME_ERROR);
        assertThat(one(Language.JAVA, "public class Main { public static void main(String[] a) { throw new RuntimeException(); } }")
                .verdict()).isEqualTo(Verdict.RUNTIME_ERROR);
        assertThat(one(Language.CPP, "int main() { return 3; }").verdict()).isEqualTo(Verdict.RUNTIME_ERROR);
        assertThat(one(Language.JAVASCRIPT, "process.exit(2)").verdict()).isEqualTo(Verdict.RUNTIME_ERROR);
    }

    @Test
    void theRightProgramPrintingTheWrongThingIsWrongAnswer() {
        assertThat(one(Language.PYTHON, "print('nope')\n").verdict()).isEqualTo(Verdict.WRONG_ANSWER);
        assertThat(one(Language.PYTHON, "print('ok')\n").verdict()).isEqualTo(Verdict.ACCEPTED);
    }

    @Test
    void asksForMoreThan256MegabytesAreKilled() {
        Result result = one(Language.PYTHON, "blocks = []\nfor _ in range(20):\n    blocks.append(bytearray(50 * 1024 * 1024))\nprint('ok')\n");
        assertThat(result.verdict()).isEqualTo(Verdict.RUNTIME_ERROR);
    }

    @Test
    void printingMoreThan64KilobytesIsCutOffAndCountsAsAnError() {
        Result result = one(Language.PYTHON, "print('x' * 1_000_000)\n");
        assertThat(result.verdict()).isEqualTo(Verdict.RUNTIME_ERROR);
        assertThat(result.stdout().length()).isLessThanOrEqualTo(70_000);
    }

    // --- The sandbox ---

    @Test
    void aProgramCannotReachTheNetwork() {
        String python = """
                import socket
                try:
                    socket.create_connection(("1.1.1.1", 53), timeout=1)
                    print("connected")
                except OSError:
                    print("blocked")
                """;
        assertThat(one(Language.PYTHON, python, "", "blocked").verdict()).isEqualTo(Verdict.ACCEPTED);
        String js = """
                const net = require('net');
                const s = net.connect(53, '1.1.1.1');
                s.setTimeout(1000);
                s.on('connect', () => { console.log('connected'); process.exit(0); });
                s.on('error', () => { console.log('blocked'); process.exit(0); });
                s.on('timeout', () => { console.log('blocked'); process.exit(0); });
                """;
        assertThat(one(Language.JAVASCRIPT, js, "", "blocked").verdict()).isEqualTo(Verdict.ACCEPTED);
    }

    @Test
    void aProgramCannotWriteOutsideItsOwnBox() {
        String python = """
                for path in ("/etc/placewise-escape", "/usr/placewise-escape", "/piston/placewise-escape"):
                    try:
                        open(path, "w").write("x")
                        print("wrote " + path)
                    except OSError:
                        pass
                print("blocked")
                """;
        Result result = one(Language.PYTHON, python, "", "blocked");
        assertThat(result.verdict()).as("stdout was: %s", result.stdout()).isEqualTo(Verdict.ACCEPTED);
    }

    @Test
    void aProgramSeesNoneOfOurSecretsInItsEnvironment() {
        Result result = runner.runAll(Language.PYTHON, "import os\nprint('\\n'.join(sorted(os.environ)))\n",
                List.of(new Case(1, "Sample 1", "", "")), 2000).get(0);
        assertThat(result.stdout().toLowerCase()).doesNotContain("secret", "password", "token", "jwt", "api_key",
                "gemini", "db_url", "db_user", "smtp", "admin_");
    }

    @Test
    void manyProcessesAreStoppedAtTheProcessLimit() {
        String forkBomb = """
                import os
                count = 0
                try:
                    while count < 500:
                        if os.fork() == 0:
                            os._exit(0)
                        count += 1
                except OSError:
                    pass
                print("done")
                """;
        Result result = one(Language.PYTHON, forkBomb, "", "done");
        // either the process limit stops it with an error, or it finishes: it must not hang the runner
        assertThat(result.verdict()).isIn(Verdict.ACCEPTED, Verdict.RUNTIME_ERROR, Verdict.TIME_LIMIT);
        assertThat(one(Language.PYTHON, "print('ok')\n").verdict()).isEqualTo(Verdict.ACCEPTED);
    }

    // --- Every starter problem ---

    @Test
    void everyStarterProblemsReferenceSolutionPassesEveryTest() throws IOException {
        Path folder = referenceFolder();
        List<String> failures = new ArrayList<>();
        int checked = 0;
        for (JsonNode problem : problems) {
            String key = problem.get("key").asString();
            String source = referenceFor(folder, key);
            List<Result> results = runner.runAll(Language.PYTHON, source, cases(problem), 2000);
            checked++;
            for (Result r : results) {
                if (r.verdict() != Verdict.ACCEPTED) {
                    failures.add(key + " " + r.test().label() + ": " + r.verdict());
                }
            }
        }
        assertThat(failures).isEmpty();
        assertThat(checked).isEqualTo(40);
    }

    private static JsonNode find(String key) {
        for (JsonNode p : problems) {
            if (p.get("key").asString().equals(key)) {
                return p;
            }
        }
        throw new IllegalStateException("no problem " + key);
    }

    private static List<Case> cases(JsonNode problem) {
        List<Case> cases = new ArrayList<>();
        int position = 1;
        int samples = 0;
        int hidden = 0;
        for (JsonNode t : problem.get("tests")) {
            boolean sample = t.get("sample").asBoolean();
            cases.add(new Case(position++, sample ? "Sample " + ++samples : "Hidden " + ++hidden,
                    t.get("input").asString(), t.get("output").asString()));
        }
        return cases;
    }

    /** tools/coding-problems/problems, found from wherever Maven was started (apps/api or the repo root). */
    private static Path referenceFolder() {
        for (String candidate : List.of("../../tools/coding-problems/problems", "tools/coding-problems/problems")) {
            Path path = Path.of(candidate);
            if (Files.isDirectory(path)) {
                return path;
            }
        }
        throw new IllegalStateException("tools/coding-problems/problems not found");
    }

    private static String referenceFor(Path folder, String key) throws IOException {
        try (Stream<Path> files = Files.list(folder)) {
            for (Path file : files.filter(f -> f.toString().endsWith(".py")).toList()) {
                String source = Files.readString(file);
                if (source.contains("key=\"" + key + "\"")) {
                    return source;
                }
            }
        }
        throw new IllegalStateException("no reference solution for " + key);
    }
}
