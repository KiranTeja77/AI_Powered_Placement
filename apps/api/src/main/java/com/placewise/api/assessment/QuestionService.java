package com.placewise.api.assessment;

import com.placewise.api.assessment.QuestionDtos.OptionDto;
import com.placewise.api.assessment.QuestionDtos.QuestionDetail;
import com.placewise.api.assessment.QuestionDtos.QuestionRequest;
import com.placewise.api.assessment.QuestionDtos.QuestionRow;
import com.placewise.api.assessment.QuestionDtos.TestCaseDto;
import com.placewise.api.common.ApiException;
import com.placewise.api.common.PageResponse;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * The shared question bank. Every teacher can read every question; a teacher edits only their own, and
 * the starter questions are read-only. A question that a test with attempts already used is frozen,
 * because changing it would change the marks students were given.
 */
@Service
class QuestionService {

    static final Set<String> TYPES = Set.of("mcq_single", "mcq_multi", "numeric", "short_answer", "coding");
    static final Set<String> DIFFICULTIES = Set.of("easy", "medium", "hard");
    static final Set<String> STATUSES = Set.of("draft", "in_review", "approved", "retired");

    private static final TypeReference<List<OptionDto>> OPTIONS = new TypeReference<>() {};
    private static final TypeReference<List<String>> STRINGS = new TypeReference<>() {};
    private static final TypeReference<List<TestCaseDto>> CASES = new TypeReference<>() {};

    private static final String COLUMNS = """
            q.id, q.type, q.text, q.topic, q.department_id, coalesce(d.name, 'All departments') AS department,
            q.difficulty, q.marks, q.explanation, q.options::text AS options, q.numeric_answer, q.tolerance,
            q.accepted_answers::text AS accepted_answers, q.test_cases::text AS test_cases, q.status, q.source,
            q.created_by, q.updated_at, q.problem_id,
            (SELECT title FROM coding_problem cp WHERE cp.id = q.problem_id) AS problem_title,
            (SELECT count(*) FROM assessment_question aq WHERE aq.question_id = q.id) AS used_in,
            EXISTS (SELECT 1 FROM assessment_question aq JOIN attempt a ON a.assessment_id = aq.assessment_id
                    WHERE aq.question_id = q.id) AS frozen
            """;
    private static final String FROM = " FROM question q LEFT JOIN department d ON d.id = q.department_id ";

    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final Clock clock;

    QuestionService(JdbcTemplate jdbc, JsonMapper json, Clock clock) {
        this.jdbc = jdbc;
        this.json = json;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    PageResponse<QuestionRow> list(UUID me, int page, int size, String search, String topic, UUID departmentId,
            String difficulty, String type, String status, String source) {
        StringBuilder where = new StringBuilder(" WHERE 1 = 1");
        List<Object> args = new ArrayList<>();
        if (search != null && !search.isBlank()) {
            where.append(" AND (q.text ILIKE ? OR q.topic ILIKE ?)");
            String like = "%" + search.trim().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            args.add(like);
            args.add(like);
        }
        if (topic != null && !topic.isBlank()) {
            where.append(" AND lower(q.topic) = lower(?)");
            args.add(topic.trim());
        }
        if (departmentId != null) {
            where.append(" AND (q.department_id = ? OR q.department_id IS NULL)");
            args.add(departmentId);
        }
        if (difficulty != null && !difficulty.isBlank()) {
            where.append(" AND q.difficulty = ?");
            args.add(difficulty);
        }
        if (type != null && !type.isBlank()) {
            where.append(" AND q.type = ?");
            args.add(type);
        }
        if (status != null && !status.isBlank()) {
            where.append(" AND q.status = ?");
            args.add(status);
        }
        if (source != null && !source.isBlank()) {
            where.append(" AND q.source = ?");
            args.add(source);
        }
        Long total = jdbc.queryForObject("SELECT count(*)" + FROM + where, Long.class, args.toArray());
        long count = total == null ? 0 : total;
        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(size);
        pageArgs.add((long) page * size);
        List<QuestionRow> rows = jdbc.query("SELECT " + COLUMNS + FROM + where
                + " ORDER BY q.source DESC, q.topic, q.created_at, q.id LIMIT ? OFFSET ?",
                (rs, i) -> row(rs, me), pageArgs.toArray());
        return new PageResponse<>(rows, page, size, count, (int) Math.ceil(count / (double) size));
    }

    @Transactional(readOnly = true)
    QuestionDetail get(UUID me, UUID id) {
        List<QuestionDetail> found = jdbc.query("SELECT " + COLUMNS + FROM + " WHERE q.id = ?",
                (rs, i) -> detail(rs, me), id);
        if (found.isEmpty()) {
            throw ApiException.notFound("Question not found.");
        }
        return found.get(0);
    }

    @Transactional
    QuestionDetail create(UUID me, QuestionRequest request) {
        Checked checked = check(request);
        UUID id = jdbc.queryForObject("""
                INSERT INTO question (type, text, topic, department_id, difficulty, marks, explanation, options,
                    numeric_answer, tolerance, accepted_answers, test_cases, status, source, created_by,
                    created_at, updated_at, problem_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?, ?::jsonb, ?::jsonb, ?, 'faculty', ?, ?, ?, ?) RETURNING id
                """, UUID.class, request.type(), request.text().trim(), request.topic().trim(),
                request.departmentId(), request.difficulty(), request.marks(), request.explanation().trim(),
                checked.options(), checked.numericAnswer(), checked.tolerance(), checked.accepted(), checked.cases(),
                checked.status(), me, java.sql.Timestamp.from(clock.instant()),
                java.sql.Timestamp.from(clock.instant()), checked.problemId());
        return get(me, id);
    }

    @Transactional
    QuestionDetail update(UUID me, UUID id, QuestionRequest request) {
        QuestionDetail existing = get(me, id);
        requireEditable(me, existing);
        Checked checked = check(request);
        jdbc.update("""
                UPDATE question SET type = ?, text = ?, topic = ?, department_id = ?, difficulty = ?, marks = ?,
                    explanation = ?, options = ?::jsonb, numeric_answer = ?, tolerance = ?,
                    accepted_answers = ?::jsonb, test_cases = ?::jsonb, status = ?, updated_at = ?,
                    problem_id = ?
                WHERE id = ?
                """, request.type(), request.text().trim(), request.topic().trim(), request.departmentId(),
                request.difficulty(), request.marks(), request.explanation().trim(), checked.options(),
                checked.numericAnswer(), checked.tolerance(), checked.accepted(), checked.cases(), checked.status(),
                java.sql.Timestamp.from(clock.instant()), checked.problemId(), id);
        return get(me, id);
    }

    /** Takes a question out of use without deleting it, which is how a question in a test is put away. */
    @Transactional
    QuestionDetail retire(UUID me, UUID id) {
        QuestionDetail existing = get(me, id);
        if (existing.source().equals("seed")) {
            throw ApiException.forbidden("seed_question", "Starter questions cannot be changed.");
        }
        UUID author = jdbc.queryForObject("SELECT created_by FROM question WHERE id = ?", UUID.class, id);
        if (!me.equals(author)) {
            throw ApiException.forbidden("not_owner", "You can change only the questions you wrote.");
        }
        jdbc.update("UPDATE question SET status = 'retired', updated_at = ? WHERE id = ?",
                java.sql.Timestamp.from(clock.instant()), id);
        return get(me, id);
    }

    @Transactional
    void delete(UUID me, UUID id) {
        QuestionDetail existing = get(me, id);
        requireEditable(me, existing);
        if (existing.usedIn() > 0) {
            throw ApiException.conflict("This question is in an assessment. Retire it instead of deleting it.",
                    Map.of());
        }
        jdbc.update("DELETE FROM question WHERE id = ?", id);
    }

    private void requireEditable(UUID me, QuestionDetail question) {
        if (question.source().equals("seed")) {
            throw ApiException.forbidden("seed_question", "Starter questions cannot be changed.");
        }
        UUID author = jdbc.queryForObject("SELECT created_by FROM question WHERE id = ?", UUID.class, question.id());
        if (!me.equals(author)) {
            throw ApiException.forbidden("not_owner", "You can change only the questions you wrote.");
        }
        if (!question.editable()) {
            throw ApiException.conflict("Students have already attempted a test with this question, so it "
                    + "can no longer change. Retire it instead.", Map.of());
        }
    }

    /** Validated, type-specific parts of a request, ready to store. */
    private record Checked(String options, BigDecimal numericAnswer, BigDecimal tolerance, String accepted,
            String cases, String status, UUID problemId) {}

    private Checked check(QuestionRequest r) {
        Map<String, String> errors = new LinkedHashMap<>();
        if (!TYPES.contains(r.type())) {
            errors.put("type", "Choose a question type");
        }
        if (!DIFFICULTIES.contains(r.difficulty())) {
            errors.put("difficulty", "Choose a difficulty");
        }
        if (r.marks().signum() <= 0 || r.marks().compareTo(BigDecimal.valueOf(100)) > 0) {
            errors.put("marks", "Marks must be more than 0 and at most 100");
        }
        String status = r.status() == null || r.status().isBlank() ? "approved" : r.status();
        if (!STATUSES.contains(status)) {
            errors.put("status", "Choose a status");
        }
        if (r.departmentId() != null && Boolean.FALSE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM department WHERE id = ?)", Boolean.class, r.departmentId()))) {
            errors.put("departmentId", "Select a department");
        }
        String options = null;
        BigDecimal numericAnswer = null;
        BigDecimal tolerance = null;
        String accepted = null;
        String cases = null;
        UUID problemId = null;
        switch (r.type()) {
            case "mcq_single", "mcq_multi" -> {
                List<OptionDto> given = r.options() == null ? List.of() : r.options();
                List<OptionDto> filled = given.stream().filter(o -> !o.text().isBlank())
                        .map(o -> new OptionDto(o.text().trim(), o.correct())).toList();
                long distinct = filled.stream().map(o -> o.text().toLowerCase()).distinct().count();
                long correct = filled.stream().filter(OptionDto::correct).count();
                if (filled.size() < 2) {
                    errors.put("options", "Add at least two options");
                } else if (distinct != filled.size()) {
                    errors.put("options", "Options must be different");
                } else if (r.type().equals("mcq_single") && correct != 1) {
                    errors.put("options", "Mark exactly one correct option");
                } else if (r.type().equals("mcq_multi") && correct < 1) {
                    errors.put("options", "Mark at least one correct option");
                } else {
                    options = json.writeValueAsString(filled);
                }
            }
            case "numeric" -> {
                if (r.numericAnswer() == null) {
                    errors.put("numericAnswer", "Enter the correct number");
                } else if (r.tolerance() != null && r.tolerance().signum() < 0) {
                    errors.put("tolerance", "Tolerance must be 0 or more");
                } else {
                    numericAnswer = r.numericAnswer();
                    tolerance = r.tolerance();
                }
            }
            case "short_answer" -> {
                List<String> answers = r.acceptedAnswers() == null ? List.of()
                        : r.acceptedAnswers().stream().map(String::trim).filter(s -> !s.isEmpty()).toList();
                if (answers.isEmpty()) {
                    errors.put("acceptedAnswers", "Enter at least one accepted answer");
                } else {
                    accepted = json.writeValueAsString(answers);
                }
            }
            case "coding" -> {
                List<TestCaseDto> tests = r.testCases() == null ? List.of() : r.testCases();
                if (r.problemId() != null) {
                    problemId = checkProblem(r.problemId(), errors);
                } else if (tests.isEmpty() || tests.stream().anyMatch(t -> t.expected().isBlank())) {
                    errors.put("testCases", "Add at least one test case with an expected output");
                } else {
                    cases = json.writeValueAsString(tests);
                }
            }
            default -> { }
        }
        if (!errors.isEmpty()) {
            throw ApiException.invalid("Some fields need attention.", errors);
        }
        return new Checked(options, numericAnswer, tolerance, accepted, cases, status, problemId);
    }

    /** A coding question may only point at a published practice problem, and only while the feature is on. */
    private UUID checkProblem(UUID problemId, Map<String, String> errors) {
        Boolean on = jdbc.query("SELECT enabled FROM feature_flag WHERE key = 'coding.in_assessments'",
                rs -> rs.next() ? rs.getBoolean(1) : false);
        if (!Boolean.TRUE.equals(on)) {
            errors.put("problemId", "Coding in mock tests is switched off");
            return null;
        }
        Integer found = jdbc.queryForObject(
                "SELECT count(*) FROM coding_problem WHERE id = ? AND status = 'published'", Integer.class, problemId);
        if (found == null || found == 0) {
            errors.put("problemId", "Pick a published practice problem");
            return null;
        }
        return problemId;
    }

    private QuestionRow row(ResultSet rs, UUID me) throws SQLException {
        return new QuestionRow(rs.getObject("id", UUID.class), rs.getString("text"), rs.getString("topic"),
                rs.getString("department"), rs.getString("difficulty"), rs.getString("type"),
                rs.getBigDecimal("marks"), rs.getString("status"), rs.getString("source"), editable(rs, me),
                rs.getInt("used_in"), rs.getObject("problem_id", UUID.class));
    }

    private boolean editable(ResultSet rs, UUID me) throws SQLException {
        return "faculty".equals(rs.getString("source")) && me.equals(rs.getObject("created_by", UUID.class))
                && !rs.getBoolean("frozen");
    }

    private QuestionDetail detail(ResultSet rs, UUID me) throws SQLException {
        String options = rs.getString("options");
        String accepted = rs.getString("accepted_answers");
        String cases = rs.getString("test_cases");
        return new QuestionDetail(rs.getObject("id", UUID.class), rs.getString("type"), rs.getString("text"),
                rs.getString("topic"), rs.getObject("department_id", UUID.class), rs.getString("department"),
                rs.getString("difficulty"), rs.getBigDecimal("marks"), rs.getString("explanation"),
                options == null ? null : json.readValue(options, OPTIONS), rs.getBigDecimal("numeric_answer"),
                rs.getBigDecimal("tolerance"), accepted == null ? null : json.readValue(accepted, STRINGS),
                cases == null ? null : json.readValue(cases, CASES), rs.getString("status"), rs.getString("source"),
                editable(rs, me), rs.getInt("used_in"), rs.getTimestamp("updated_at").toInstant(),
                rs.getObject("problem_id", UUID.class), rs.getString("problem_title"));
    }
}
