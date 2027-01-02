package com.placewise.api.coding;

import com.placewise.api.coding.CodeRunner.Case;
import com.placewise.api.coding.CodeRunner.Result;
import com.placewise.api.coding.CodingDtos.CodingStats;
import com.placewise.api.coding.CodingDtos.ProblemDetail;
import com.placewise.api.coding.CodingDtos.ProblemList;
import com.placewise.api.coding.CodingDtos.ProblemRow;
import com.placewise.api.coding.CodingDtos.RunRequest;
import com.placewise.api.coding.CodingDtos.RunResponse;
import com.placewise.api.coding.CodingDtos.SampleResult;
import com.placewise.api.coding.CodingDtos.SampleTest;
import com.placewise.api.coding.CodingDtos.SubmissionDetail;
import com.placewise.api.coding.CodingDtos.SubmissionRow;
import com.placewise.api.coding.CodingDtos.SubmitResponse;
import com.placewise.api.coding.CodingDtos.Tally;
import com.placewise.api.coding.CodingDtos.TestOutcome;
import com.placewise.api.coding.CodingDtos.TopicTally;
import com.placewise.api.common.ApiException;
import java.sql.Array;
import java.sql.SQLException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * A student practising: the problem list, a problem, running code against the samples, submitting
 * against every test, and history and progress. Hidden tests are read here only to be run; nothing
 * that leaves this class contains a hidden input or expected output. Code, inputs and outputs are
 * never logged.
 */
@Service
class CodingService {

    /** A sample run shows the program's own output, cut so one runaway print cannot fill a page. */
    private static final int SHOWN_OUTPUT = 2_000;

    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final CodeRunner runner;
    private final RunnerReadiness readiness;
    private final RunRateLimiter limiter;
    private final Clock clock;

    CodingService(JdbcTemplate jdbc, JsonMapper json, CodeRunner runner, RunnerReadiness readiness,
            RunRateLimiter limiter, Clock clock) {
        this.readiness = readiness;
        this.jdbc = jdbc;
        this.json = json;
        this.runner = runner;
        this.limiter = limiter;
        this.clock = clock;
    }

    // --- The list and one problem ---

    ProblemList list(UUID student, String difficulty, String topic, String solvedFilter, String search) {
        List<ProblemRow> all = jdbc.query("""
                SELECT p.id, p.title, p.difficulty, p.topics,
                       EXISTS (SELECT 1 FROM coding_submission s WHERE s.problem_id = p.id
                               AND s.student_id = ? AND s.verdict = 'accepted') AS solved,
                       EXISTS (SELECT 1 FROM coding_submission s WHERE s.problem_id = p.id
                               AND s.student_id = ?) AS attempted
                FROM coding_problem p
                WHERE p.status = 'published'
                ORDER BY CASE p.difficulty WHEN 'easy' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, p.title
                """, (rs, i) -> new ProblemRow(rs.getObject("id", UUID.class), rs.getString("title"),
                rs.getString("difficulty"), topics(rs.getArray("topics")), rs.getBoolean("solved"),
                rs.getBoolean("attempted")), student, student);
        String needle = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        List<ProblemRow> shown = all.stream()
                .filter(p -> difficulty == null || difficulty.isBlank() || p.difficulty().equals(difficulty))
                .filter(p -> topic == null || topic.isBlank() || p.topics().contains(topic))
                .filter(p -> switch (solvedFilter == null ? "" : solvedFilter) {
                    case "solved" -> p.solved();
                    case "unsolved" -> !p.solved();
                    default -> true;
                })
                .filter(p -> needle.isEmpty() || p.title().toLowerCase(Locale.ROOT).contains(needle))
                .toList();
        int solved = (int) all.stream().filter(ProblemRow::solved).count();
        return new ProblemList(shown, all.size(), solved, streak(student));
    }

    /** The limit per test in each language: the problem's base limit times the language's factor. */
    static Map<String, Integer> limits(int baseLimitMs) {
        Map<String, Integer> limits = new LinkedHashMap<>();
        for (Language language : Language.values()) {
            limits.put(language.code(), language.limitMs(baseLimitMs));
        }
        return limits;
    }

    ProblemDetail detail(UUID student, UUID id) {
        List<ProblemDetail> found = jdbc.query("""
                SELECT p.id, p.title, p.statement, p.constraints, p.difficulty, p.topics, p.starter_code::text AS starter,
                       p.similar_url, p.time_limit_ms,
                       EXISTS (SELECT 1 FROM coding_submission s WHERE s.problem_id = p.id
                               AND s.student_id = ? AND s.verdict = 'accepted') AS solved
                FROM coding_problem p WHERE p.id = ? AND p.status = 'published'
                """, (rs, i) -> new ProblemDetail(rs.getObject("id", UUID.class), rs.getString("title"),
                rs.getString("statement"), lines(rs.getString("constraints")), rs.getString("difficulty"),
                topics(rs.getArray("topics")), starter(rs.getString("starter")), samples(id),
                rs.getString("similar_url"), rs.getInt("time_limit_ms"),
                limits(rs.getInt("time_limit_ms")), rs.getBoolean("solved")), student, id);
        if (found.isEmpty()) {
            throw ApiException.notFound("Problem not found.");
        }
        return found.get(0);
    }

    // --- Run and submit ---

    /** Runs the code against the sample tests. Nothing is saved. */
    RunResponse run(UUID student, UUID problemId, RunRequest request) {
        Language language = language(request.language());
        int limit = published(problemId);
        limiter.acquire(student);
        List<Case> cases = cases(problemId, true);
        List<Result> results = execute(language, request.code(), cases, limit);
        List<SampleResult> shown = results.stream()
                .map(r -> new SampleResult(r.test().position(), r.test().label(), r.verdict().code(), r.timeMs(),
                        r.test().input(), r.test().expected(), cut(r.stdout())))
                .toList();
        int passed = (int) results.stream().filter(r -> r.verdict() == Verdict.ACCEPTED).count();
        Verdict overall = Grader.overall(results.stream().map(Result::verdict).toList());
        return new RunResponse(overall.code(), passed, results.size(), shown);
    }

    /** Runs the code against every test, samples and hidden, and saves the result. */
    SubmitResponse submit(UUID student, UUID problemId, RunRequest request) {
        Language language = language(request.language());
        int limit = published(problemId);
        limiter.acquire(student);
        List<Case> cases = cases(problemId, null);
        List<Result> results = execute(language, request.code(), cases, limit);
        List<Verdict> verdicts = results.stream().map(Result::verdict).toList();
        Verdict overall = Grader.overall(verdicts);
        int passed = (int) verdicts.stream().filter(v -> v == Verdict.ACCEPTED).count();
        Integer runtime = overall == Verdict.COMPILE_ERROR ? null
                : results.stream().mapToInt(Result::timeMs).max().orElse(0);
        List<TestOutcome> outcomes = results.stream()
                .map(r -> new TestOutcome(r.test().position(), r.test().label(), r.verdict().code(), r.timeMs()))
                .toList();
        UUID id = jdbc.queryForObject("""
                INSERT INTO coding_submission (student_id, problem_id, language, code, verdict, passed, total,
                    runtime_ms, results)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb) RETURNING id
                """, UUID.class, student, problemId, language.code(), request.code(), overall.code(), passed,
                results.size(), runtime, json.writeValueAsString(outcomes));
        return new SubmitResponse(id, overall.code(), passed, results.size(), runtime, outcomes);
    }

    // --- History and progress ---

    List<SubmissionRow> history(UUID student, UUID problemId) {
        return jdbc.query("""
                SELECT id, language, verdict, passed, total, runtime_ms, created_at
                FROM coding_submission WHERE student_id = ? AND problem_id = ?
                ORDER BY created_at DESC LIMIT 50
                """, (rs, i) -> new SubmissionRow(rs.getObject("id", UUID.class), rs.getString("language"),
                rs.getString("verdict"), rs.getInt("passed"), rs.getInt("total"),
                (Integer) rs.getObject("runtime_ms"), rs.getTimestamp("created_at").toInstant()), student, problemId);
    }

    SubmissionDetail submission(UUID student, UUID id) {
        List<SubmissionDetail> found = jdbc.query("""
                SELECT id, problem_id, language, code, verdict, passed, total, runtime_ms, created_at, results::text AS results
                FROM coding_submission WHERE id = ? AND student_id = ?
                """, (rs, i) -> new SubmissionDetail(rs.getObject("id", UUID.class),
                rs.getObject("problem_id", UUID.class), rs.getString("language"), rs.getString("code"),
                rs.getString("verdict"), rs.getInt("passed"), rs.getInt("total"),
                (Integer) rs.getObject("runtime_ms"), rs.getTimestamp("created_at").toInstant(),
                json.readValue(rs.getString("results"), new TypeReference<List<TestOutcome>>() {})), id, student);
        if (found.isEmpty()) {
            throw ApiException.notFound("Submission not found.");
        }
        return found.get(0);
    }

    CodingStats stats(UUID student) {
        record Row(String difficulty, String topic, boolean solved) {}
        List<Row> rows = jdbc.query("""
                SELECT p.difficulty, p.topics[1] AS topic,
                       EXISTS (SELECT 1 FROM coding_submission s WHERE s.problem_id = p.id
                               AND s.student_id = ? AND s.verdict = 'accepted') AS solved
                FROM coding_problem p WHERE p.status = 'published'
                """, (rs, i) -> new Row(rs.getString("difficulty"), rs.getString("topic"), rs.getBoolean("solved")),
                student);
        Map<String, Tally> byDifficulty = new LinkedHashMap<>();
        for (String d : List.of("easy", "medium", "hard")) {
            List<Row> of = rows.stream().filter(r -> r.difficulty().equals(d)).toList();
            byDifficulty.put(d, new Tally((int) of.stream().filter(Row::solved).count(), of.size()));
        }
        Map<String, List<Row>> grouped = rows.stream().collect(Collectors.groupingBy(Row::topic));
        List<TopicTally> byTopic = grouped.entrySet().stream()
                .map(e -> new TopicTally(e.getKey(), (int) e.getValue().stream().filter(Row::solved).count(),
                        e.getValue().size()))
                .sorted((a, b) -> a.topic().compareTo(b.topic()))
                .toList();
        int solved = (int) rows.stream().filter(Row::solved).count();
        return new CodingStats(solved, rows.size(), streak(student), byDifficulty, byTopic);
    }

    // --- Helpers ---

    /** Consecutive days, ending today or yesterday, on which the student had an accepted submission. */
    int streak(UUID student) {
        List<LocalDate> days = jdbc.query("""
                SELECT DISTINCT (created_at AT TIME ZONE 'UTC')::date AS day
                FROM coding_submission WHERE student_id = ? AND verdict = 'accepted' ORDER BY day DESC
                """, (rs, i) -> rs.getObject("day", LocalDate.class), student);
        LocalDate today = clock.instant().atZone(ZoneOffset.UTC).toLocalDate();
        LocalDate expected = days.contains(today) ? today : today.minusDays(1);
        int count = 0;
        for (LocalDate day : days) {
            if (day.equals(expected)) {
                count++;
                expected = expected.minusDays(1);
            } else if (day.isBefore(expected)) {
                break;
            }
        }
        return count;
    }

    private List<Result> execute(Language language, String code, List<Case> cases, int limit) {
        readiness.requireReady();
        try {
            return runner.runAll(language, code, cases, limit);
        } catch (RunnerUnavailableException e) {
            readiness.reportFailure();
            throw readiness.unavailable();
        }
    }

    private static Language language(String code) {
        return Language.fromCode(code).orElseThrow(() -> ApiException.invalid("Some fields need attention.",
                Map.of("language", "Choose Python, Java, C++ or JavaScript.")));
    }

    /** The time limit of a published problem, or 404. */
    private int published(UUID problemId) {
        List<Integer> limit = jdbc.query("SELECT time_limit_ms FROM coding_problem WHERE id = ? AND status = 'published'",
                (rs, i) -> rs.getInt(1), problemId);
        if (limit.isEmpty()) {
            throw ApiException.notFound("Problem not found.");
        }
        return limit.get(0);
    }

    /** Tests in order. {@code sampleOnly} true for samples, null for all; labels count within each kind. */
    private List<Case> cases(UUID problemId, Boolean sampleOnly) {
        record T(int position, boolean sample, String input, String output) {}
        List<T> tests = jdbc.query("""
                SELECT position, sample, input, expected_output FROM coding_test WHERE problem_id = ?
                ORDER BY position
                """, (rs, i) -> new T(rs.getInt(1), rs.getBoolean(2), rs.getString(3), rs.getString(4)), problemId);
        List<Case> cases = new ArrayList<>();
        int samples = 0;
        int hidden = 0;
        for (T t : tests) {
            String label = t.sample() ? "Sample " + ++samples : "Hidden " + ++hidden;
            if (sampleOnly == null || sampleOnly == t.sample()) {
                cases.add(new Case(t.position(), label, t.input(), t.output()));
            }
        }
        return cases;
    }

    private List<SampleTest> samples(UUID problemId) {
        return jdbc.query("""
                SELECT position, input, expected_output, explanation FROM coding_test
                WHERE problem_id = ? AND sample ORDER BY position
                """, (rs, i) -> new SampleTest(rs.getInt(1), rs.getString(2), rs.getString(3), rs.getString(4)),
                problemId);
    }

    private Map<String, String> starter(String raw) {
        return json.readValue(raw, new TypeReference<Map<String, String>>() {});
    }

    private static List<String> lines(String text) {
        return text == null ? List.of()
                : text.lines().map(String::strip).filter(s -> !s.isEmpty()).toList();
    }

    static List<String> topics(Array array) throws SQLException {
        return Arrays.asList((String[]) array.getArray());
    }

    private static String cut(String text) {
        if (text == null) {
            return "";
        }
        return text.length() <= SHOWN_OUTPUT ? text : text.substring(0, SHOWN_OUTPUT) + "\n[output cut]";
    }
}
