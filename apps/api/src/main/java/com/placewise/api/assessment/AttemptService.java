package com.placewise.api.assessment;

import com.placewise.api.assessment.AssessmentDtos.ProctoringDto;
import com.placewise.api.assessment.AttemptDtos.AnswerRequest;
import com.placewise.api.assessment.AttemptDtos.AnswerReview;
import com.placewise.api.assessment.AttemptDtos.AttemptResult;
import com.placewise.api.assessment.AttemptDtos.AttemptView;
import com.placewise.api.assessment.AttemptDtos.ProgressPoint;
import com.placewise.api.assessment.AttemptDtos.RecommendedPractice;
import com.placewise.api.assessment.AttemptDtos.ProctoringState;
import com.placewise.api.assessment.AttemptDtos.SavedAnswer;
import com.placewise.api.assessment.AttemptDtos.ScoreSummary;
import com.placewise.api.assessment.AttemptDtos.StudentAssessment;
import com.placewise.api.assessment.AttemptDtos.StudentAssessmentDetail;
import com.placewise.api.assessment.AttemptDtos.SubmitResult;
import com.placewise.api.assessment.AttemptDtos.TakeQuestion;
import com.placewise.api.assessment.AttemptDtos.TopicProgress;
import com.placewise.api.assessment.AttemptDtos.TopicScore;
import com.placewise.api.assessment.ProctoringDtos.StartRequest;
import com.placewise.api.assessment.AssessmentDtos.SectionDto;
import com.placewise.api.assessment.QuestionDtos.OptionDto;
import com.placewise.api.assessment.Scoring.Grade;
import com.placewise.api.assessment.Scoring.Key;
import com.placewise.api.assessment.Scoring.Option;
import com.placewise.api.common.ApiException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.security.SecureRandom;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * A student taking tests: the list, starting and resuming an attempt, autosaving answers, submitting,
 * and scoring. The server decides when time is up; the browser's clock is only a display.
 *
 * <p>No method here returns an answer key to a student before the attempt is over, and answers are
 * never logged.
 */
@Service
class AttemptService {

    /** A save or submit that arrives this soon after the deadline still counts. */
    static final Duration GRACE = Duration.ofSeconds(5);

    /** Topics below this share of marks are recommended for more practice. */
    private static final double WEAK_BELOW = 0.6;

    private static final TypeReference<List<String>> STRINGS = new TypeReference<>() {};
    private static final TypeReference<List<OptionDto>> OPTIONS = new TypeReference<>() {};
    private static final TypeReference<List<SectionDto>> SECTIONS = new TypeReference<>() {};

    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final Clock clock;

    AttemptService(JdbcTemplate jdbc, JsonMapper json, Clock clock) {
        this.jdbc = jdbc;
        this.json = json;
        this.clock = clock;
    }

    private Timestamp now() {
        return Timestamp.from(clock.instant());
    }

    // ---- listing ---------------------------------------------------------------------------------

    @Transactional
    List<StudentAssessment> list(UUID student) {
        expireFor(student);
        Instant now = clock.instant();
        return jdbc.query(visibleSql(null), (rs, i) -> summary(rs, now), student, student, student, student);
    }

    @Transactional
    StudentAssessmentDetail detail(UUID student, UUID id) {
        expireFor(student);
        Instant now = clock.instant();
        List<StudentAssessmentDetail> found = jdbc.query(visibleSql(id), (rs, i) -> {
            StudentAssessment s = summary(rs, now);
            List<SectionDto> sections = json.readValue(rs.getString("sections_json"), SECTIONS);
            return new StudentAssessmentDetail(s.id(), s.title(), s.track(), s.status(), s.startsAt(), s.endsAt(),
                    s.durationMinutes(), s.questionCount(), s.totalMarks(), s.maxAttempts(), s.attemptsUsed(),
                    s.attemptId(), json.readValue(rs.getString("proctoring_json"), ProctoringDto.class),
                    sections.stream().map(SectionDto::name).toList());
        }, student, student, student, student, id);
        if (found.isEmpty()) {
            throw ApiException.notFound("Assessment not found.");
        }
        return found.get(0);
    }

    private static String visibleSql(UUID id) {
        return """
                SELECT a.id, a.title, a.track, a.starts_at, a.ends_at, a.duration_minutes, a.total_marks,
                       a.max_attempts, a.sections::text AS sections_json, a.proctoring::text AS proctoring_json,
                       (SELECT count(*) FROM assessment_question aq WHERE aq.assessment_id = a.id) AS questions,
                       (SELECT count(*) FROM attempt t WHERE t.assessment_id = a.id AND t.student_id = ?
                            AND t.status <> 'in_progress') AS used,
                       (SELECT t.id FROM attempt t WHERE t.assessment_id = a.id AND t.student_id = ?
                            AND t.status = 'in_progress' LIMIT 1) AS open_id,
                       (SELECT t.id FROM attempt t WHERE t.assessment_id = a.id AND t.student_id = ?
                            AND t.status <> 'in_progress' ORDER BY t.attempt_no DESC LIMIT 1) AS last_id
                FROM assessment a
                WHERE a.published AND (a.department_id IS NULL
                      OR a.department_id = (SELECT s.department_id FROM student s WHERE s.user_id = ?))
                """ + (id == null ? " ORDER BY a.starts_at DESC, a.id" : " AND a.id = ?");
    }

    private StudentAssessment summary(ResultSet rs, Instant now) throws SQLException {
        Instant starts = rs.getTimestamp("starts_at").toInstant();
        Instant ends = rs.getTimestamp("ends_at").toInstant();
        int used = rs.getInt("used");
        int max = rs.getInt("max_attempts");
        UUID open = rs.getObject("open_id", UUID.class);
        UUID last = rs.getObject("last_id", UUID.class);
        String status;
        if (open != null) {
            status = "in_progress";
        } else if (used >= max) {
            status = "completed";
        } else if (now.isBefore(starts)) {
            status = "upcoming";
        } else if (now.isAfter(ends)) {
            status = used > 0 ? "completed" : "closed";
        } else {
            status = "available";
        }
        return new StudentAssessment(rs.getObject("id", UUID.class), rs.getString("title"), rs.getString("track"),
                status, starts, ends, rs.getInt("duration_minutes"), rs.getInt("questions"),
                rs.getBigDecimal("total_marks"), max, used, open != null ? open : last);
    }

    // ---- starting and resuming ---------------------------------------------------------------------

    @Transactional
    AttemptView start(UUID student, UUID assessmentId, StartRequest request) {
        expireFor(student);
        StudentAssessmentDetail assessment = detail(student, assessmentId);
        if (assessment.status().equals("in_progress")) {
            return view(student, assessment.attemptId());
        }
        Instant now = clock.instant();
        if (assessment.questionCount() == 0) {
            throw ApiException.conflict("This assessment has no questions yet.", Map.of());
        }
        if (assessment.attemptsUsed() >= assessment.maxAttempts()) {
            throw ApiException.conflict("You have used all your attempts for this assessment.", Map.of());
        }
        if (now.isBefore(assessment.startsAt())) {
            throw ApiException.conflict("This assessment has not opened yet.", Map.of());
        }
        if (now.isAfter(assessment.endsAt())) {
            throw ApiException.conflict("This assessment has closed.", Map.of());
        }
        BigDecimal max = jdbc.queryForObject("SELECT coalesce(sum(marks), 0) FROM assessment_question "
                + "WHERE assessment_id = ?", BigDecimal.class, assessmentId);
        ProctoringDto settings = assessment.proctoring();
        String level = effectiveLevel(settings.level());
        int extraMinutes = 0;
        boolean exempt = false;
        boolean noCamera = false;
        List<Map<String, Object>> exemption = jdbc.queryForList("SELECT extra_minutes, no_camera FROM "
                + "proctoring_exemption WHERE assessment_id = ? AND student_id = ?", assessmentId, student);
        if (!exemption.isEmpty()) {
            extraMinutes = (Integer) exemption.get(0).get("extra_minutes");
            noCamera = (Boolean) exemption.get(0).get("no_camera");
            exempt = true;
            if (noCamera && level.equals("strict")) {
                level = "basic";
            }
        }
        boolean consent = request != null && Boolean.TRUE.equals(request.consent());
        if (!level.equals("off") && !consent) {
            throw new ApiException(HttpStatus.CONFLICT, "consent_required",
                    "You need to agree to the monitoring before you can start this test.", Map.of(), null);
        }
        boolean fallback = false;
        if (level.equals("strict") && request != null && "denied".equals(request.camera())) {
            if (!settings.allowBasicFallback()) {
                throw new ApiException(HttpStatus.CONFLICT, "camera_required",
                        "This test needs your camera, and it is not available. Allow the camera for this site, "
                                + "or ask your teacher about another way to take the test.", Map.of(), null);
            }
            level = "basic";
            fallback = true;
        }
        try {
            UUID attemptId = jdbc.queryForObject("""
                    INSERT INTO attempt (assessment_id, student_id, attempt_no, started_at, deadline_at, max_score,
                        shuffle_seed, proctoring_level, consented_at, extra_minutes, exempt)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id
                    """, UUID.class, assessmentId, student, assessment.attemptsUsed() + 1, Timestamp.from(now),
                    Timestamp.from(now.plusSeconds((assessment.durationMinutes() + extraMinutes) * 60L)), max,
                    new SecureRandom().nextLong(), level, level.equals("off") ? null : Timestamp.from(now),
                    extraMinutes, exempt);
            if (!level.equals("off")) {
                jdbc.update("INSERT INTO attempt_event (attempt_id, type, occurred_at) VALUES (?, 'consent_given', ?)",
                        attemptId, Timestamp.from(now));
            }
            if (fallback) {
                jdbc.update("INSERT INTO attempt_event (attempt_id, type, occurred_at) VALUES (?, 'camera_denied', ?)",
                        attemptId, Timestamp.from(now));
            }
            return view(student, attemptId);
        } catch (DuplicateKeyException twoTabs) {
            // Two requests started at once; the other one won. Use its attempt.
            UUID open = jdbc.queryForObject("SELECT id FROM attempt WHERE assessment_id = ? AND student_id = ? "
                    + "AND status = 'in_progress'", UUID.class, assessmentId, student);
            return view(student, open);
        }
    }

    /** A test is only proctored while the feature is on; a strict one needs the camera feature too. */
    private String effectiveLevel(String level) {
        if (level.equals("off") || !flagOn("proctoring.monitoring")) {
            return "off";
        }
        return level.equals("strict") && !flagOn("proctoring.camera_check") ? "basic" : level;
    }

    private boolean flagOn(String key) {
        return Boolean.TRUE.equals(jdbc.query("SELECT enabled FROM feature_flag WHERE key = ?",
                rs -> rs.next() ? rs.getBoolean(1) : false, key));
    }

    static ApiException sessionReplaced() {
        return new ApiException(HttpStatus.CONFLICT, "session_replaced",
                "This test is open in another tab or device, so this one is paused.", Map.of(), null);
    }

    /** The test player's state. Also the way back into an attempt after a refresh. */
    @Transactional
    AttemptView view(UUID student, UUID attemptId) {
        finalizeIfExpired(attemptId);
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT t.assessment_id, t.attempt_no, t.status, t.started_at, t.deadline_at,
                       t.shuffle_seed, t.proctoring_level, t.warnings, t.exempt,
                       a.title, a.sections::text AS sections_json, a.proctoring::text AS proctoring_json
                FROM attempt t JOIN assessment a ON a.id = t.assessment_id
                WHERE t.id = ? AND t.student_id = ?""", attemptId, student);
        if (rows.isEmpty()) {
            throw ApiException.notFound("Attempt not found.");
        }
        Map<String, Object> row = rows.get(0);
        UUID assessmentId = (UUID) row.get("assessment_id");
        Map<String, String> sectionNames = json.readValue((String) row.get("sections_json"), SECTIONS).stream()
                .collect(Collectors.toMap(SectionDto::id, SectionDto::name, (a, b) -> a, LinkedHashMap::new));
        List<TakeQuestion> questions = jdbc.query("""
                SELECT q.id, q.text, q.type, q.options::text AS options, aq.marks, aq.section_id,
                       q.problem_id, cp.title AS problem_title
                FROM assessment_question aq JOIN question q ON q.id = aq.question_id
                LEFT JOIN coding_problem cp ON cp.id = q.problem_id
                WHERE aq.assessment_id = ? ORDER BY aq.position""", (rs, i) -> {
            String options = rs.getString("options");
            List<String> texts = options == null ? List.of()
                    : json.readValue(options, OPTIONS).stream().map(OptionDto::text).toList();
            return new TakeQuestion(rs.getObject("id", UUID.class), rs.getString("text"), rs.getString("type"),
                    texts, rs.getBigDecimal("marks"), sectionNames.getOrDefault(rs.getString("section_id"), ""),
                    rs.getObject("problem_id", UUID.class), rs.getString("problem_title"));
        }, assessmentId);
        long seed = (Long) row.get("shuffle_seed");
        questions = shuffled(questions, seed);
        ProctoringDto settings = json.readValue((String) row.get("proctoring_json"), ProctoringDto.class);
        String level = (String) row.get("proctoring_level");
        ProctoringState proctoring = new ProctoringState(level, (Integer) row.get("warnings"),
                settings.warningThreshold(), settings.autoSubmit(), (Boolean) row.get("exempt"),
                settings.level().equals("strict") && level.equals("basic"));
        List<SavedAnswer> answers = jdbc.query("SELECT question_id, response::text AS response, flagged "
                + "FROM answer WHERE attempt_id = ?", (rs, i) -> new SavedAnswer(rs.getObject("question_id", UUID.class),
                json.readValue(rs.getString("response"), STRINGS), rs.getBoolean("flagged")), attemptId);
        return new AttemptView(attemptId, assessmentId, (String) row.get("title"), (Integer) row.get("attempt_no"),
                (String) row.get("status"), ((Timestamp) row.get("started_at")).toInstant(),
                ((Timestamp) row.get("deadline_at")).toInstant(), clock.instant(), questions, answers, proctoring);
    }

    /**
     * Each student sees the questions of a section, and the options of a multiple-choice question, in an
     * order fixed by the attempt's own seed. The same seed gives the same order again, so a teacher can see
     * what the student saw. Sections keep their order.
     */
    static List<TakeQuestion> shuffled(List<TakeQuestion> questions, long seed) {
        Map<String, List<TakeQuestion>> bySection = new LinkedHashMap<>();
        questions.forEach(q -> bySection.computeIfAbsent(q.section(), k -> new ArrayList<>()).add(q));
        List<TakeQuestion> out = new ArrayList<>();
        bySection.forEach((section, group) -> Shuffle.of(group, seed, section).forEach(q -> {
            boolean choice = q.type().equals("mcq_single") || q.type().equals("mcq_multi");
            out.add(choice ? new TakeQuestion(q.id(), q.prompt(), q.type(), Shuffle.of(q.options(), seed,
                    q.id().toString()), q.marks(), q.section(), q.problemId(), q.problemTitle()) : q);
        }));
        return out;
    }

    // ---- answering -----------------------------------------------------------------------------------

    /** Saves one answer. Returns false when time was already up, in which case the attempt is closed. */
    @Transactional
    boolean save(UUID student, UUID attemptId, UUID questionId, AnswerRequest request, UUID session) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT t.status, t.deadline_at, t.assessment_id, t.session_id FROM attempt t
                WHERE t.id = ? AND t.student_id = ? FOR UPDATE""", attemptId, student);
        if (rows.isEmpty()) {
            throw ApiException.notFound("Attempt not found.");
        }
        Map<String, Object> row = rows.get(0);
        if (!"in_progress".equals(row.get("status"))) {
            return false;
        }
        Instant deadline = ((Timestamp) row.get("deadline_at")).toInstant();
        if (clock.instant().isAfter(deadline.plus(GRACE))) {
            finalizeIfExpired(attemptId);
            return false;
        }
        UUID holder = (UUID) row.get("session_id");
        if (session != null && holder != null && !holder.equals(session)) {
            throw sessionReplaced();
        }
        Integer inTest = jdbc.queryForObject("SELECT count(*) FROM assessment_question WHERE assessment_id = ? "
                + "AND question_id = ?", Integer.class, row.get("assessment_id"), questionId);
        if (inTest == null || inTest == 0) {
            throw ApiException.notFound("Question not found.");
        }
        jdbc.update("""
                INSERT INTO answer (attempt_id, question_id, response, flagged, saved_at)
                VALUES (?, ?, ?::jsonb, ?, ?)
                ON CONFLICT (attempt_id, question_id)
                DO UPDATE SET response = EXCLUDED.response, flagged = EXCLUDED.flagged, saved_at = EXCLUDED.saved_at
                """, attemptId, questionId, json.writeValueAsString(request.values()), request.flagged(), now());
        return true;
    }

    @Transactional
    SubmitResult submit(UUID student, UUID attemptId) {
        Integer mine = jdbc.queryForObject("SELECT count(*) FROM attempt WHERE id = ? AND student_id = ?",
                Integer.class, attemptId, student);
        if (mine == null || mine == 0) {
            throw ApiException.notFound("Attempt not found.");
        }
        finalizeAttempt(attemptId);
        return jdbc.queryForObject("SELECT id, status, score, max_score, pending_count FROM attempt WHERE id = ?",
                (rs, i) -> new SubmitResult(rs.getObject("id", UUID.class), rs.getString("status"),
                        rs.getBigDecimal("score"), rs.getBigDecimal("max_score"), rs.getInt("pending_count")),
                attemptId);
    }

    // ---- scoring -------------------------------------------------------------------------------------

    /** Closes attempts of this student whose time ran out. */
    private void expireFor(UUID student) {
        List<UUID> stale = jdbc.queryForList("SELECT id FROM attempt WHERE student_id = ? AND status = 'in_progress' "
                + "AND deadline_at < ?", UUID.class, student, Timestamp.from(clock.instant().minus(GRACE)));
        stale.forEach(this::finalizeAttempt);
    }

    void finalizeIfExpired(UUID attemptId) {
        Integer stale = jdbc.queryForObject("SELECT count(*) FROM attempt WHERE id = ? AND status = 'in_progress' "
                + "AND deadline_at < ?", Integer.class, attemptId, Timestamp.from(clock.instant().minus(GRACE)));
        if (stale != null && stale > 0) {
            finalizeAttempt(attemptId);
        }
    }

    /** Called by the sweeper every 15 seconds; returns how many attempts it closed. */
    @Transactional
    int sweepExpired() {
        List<UUID> stale = jdbc.queryForList("SELECT id FROM attempt WHERE status = 'in_progress' AND deadline_at < ?",
                UUID.class, Timestamp.from(clock.instant().minus(GRACE)));
        stale.forEach(this::finalizeAttempt);
        return stale.size();
    }

    /** Scores every question of the attempt and closes it. Safe to call twice. */
    void finalizeAttempt(UUID attemptId) {
        List<Map<String, Object>> locked = jdbc.queryForList("SELECT assessment_id, student_id, started_at, status, "
                + "deadline_at FROM attempt WHERE id = ? FOR UPDATE", attemptId);
        if (locked.isEmpty() || !"in_progress".equals(locked.get(0).get("status"))) {
            return;
        }
        UUID assessmentId = (UUID) locked.get(0).get("assessment_id");
        UUID studentId = (UUID) locked.get(0).get("student_id");
        Instant startedAt = ((Timestamp) locked.get(0).get("started_at")).toInstant();
        Instant deadline = ((Timestamp) locked.get(0).get("deadline_at")).toInstant();
        Instant now = clock.instant();
        boolean late = now.isAfter(deadline);

        jdbc.query("""
                SELECT aq.question_id, aq.marks, q.type, q.options::text AS options, q.numeric_answer, q.tolerance,
                       q.problem_id, ans.response::text AS response
                FROM assessment_question aq JOIN question q ON q.id = aq.question_id
                LEFT JOIN answer ans ON ans.attempt_id = ? AND ans.question_id = aq.question_id
                WHERE aq.assessment_id = ?""", rs -> {
            List<String> response = rs.getString("response") == null ? List.of()
                    : json.readValue(rs.getString("response"), STRINGS);
            UUID problemId = rs.getObject("problem_id", UUID.class);
            Grade grade = "coding".equals(rs.getString("type")) && problemId != null
                    ? codingGrade(studentId, problemId, startedAt, now, rs.getBigDecimal("marks"))
                    : Scoring.grade(key(rs), response);
            jdbc.update("""
                    INSERT INTO answer (attempt_id, question_id, response, saved_at, correct, awarded)
                    VALUES (?, ?, '[]'::jsonb, ?, ?, ?)
                    ON CONFLICT (attempt_id, question_id) DO UPDATE SET correct = EXCLUDED.correct,
                        awarded = EXCLUDED.awarded
                    """, attemptId, rs.getObject("question_id", UUID.class), Timestamp.from(now), grade.correct(),
                    grade.awarded());
        }, attemptId, assessmentId);

        jdbc.update("UPDATE attempt SET status = ?, submitted_at = ?, auto_reason = ? WHERE id = ?",
                late ? "auto_submitted" : "submitted", Timestamp.from(late ? deadline : now), late ? "time" : null,
                attemptId);
        recompute(attemptId);
    }

    /**
     * A coding question is marked by what the student submitted on its practice problem while the attempt was
     * open: the best submission gives marks in proportion to the hidden and sample tests it passed. Nothing
     * submitted is zero, not "waiting for a teacher".
     */
    private Grade codingGrade(UUID student, UUID problem, Instant from, Instant to, BigDecimal marks) {
        List<int[]> best = jdbc.query("""
                SELECT passed, total FROM coding_submission
                WHERE student_id = ? AND problem_id = ? AND created_at >= ? AND created_at <= ? AND total > 0
                ORDER BY passed::numeric / total DESC, created_at DESC LIMIT 1""",
                (rs, i) -> new int[] {rs.getInt("passed"), rs.getInt("total")}, student, problem,
                Timestamp.from(from), Timestamp.from(to));
        if (best.isEmpty()) {
            return new Grade(false, BigDecimal.ZERO);
        }
        int passed = best.get(0)[0];
        int total = best.get(0)[1];
        BigDecimal awarded = marks.multiply(BigDecimal.valueOf(passed))
                .divide(BigDecimal.valueOf(total), 2, java.math.RoundingMode.HALF_UP);
        return new Grade(passed == total, awarded);
    }

    /** Adds up the marks and counts the short answers still waiting for a teacher. */
    void recompute(UUID attemptId) {
        jdbc.update("""
                UPDATE attempt SET score = (SELECT coalesce(sum(awarded), 0) FROM answer WHERE attempt_id = attempt.id),
                       pending_count = (SELECT count(*) FROM answer WHERE attempt_id = attempt.id AND awarded IS NULL)
                WHERE id = ?""", attemptId);
    }

    private Key key(ResultSet rs) throws SQLException {
        String options = rs.getString("options");
        List<Option> parsed = options == null ? List.of()
                : json.readValue(options, OPTIONS).stream().map(o -> new Option(o.text(), o.correct())).toList();
        return new Key(rs.getString("type"), rs.getBigDecimal("marks"), parsed, rs.getBigDecimal("numeric_answer"),
                rs.getBigDecimal("tolerance"));
    }

    // ---- results and progress ------------------------------------------------------------------------

    @Transactional
    AttemptResult result(UUID student, UUID attemptId) {
        finalizeIfExpired(attemptId);
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT t.assessment_id, t.status, t.score, t.max_score, t.pending_count, t.started_at, t.submitted_at,
                       a.title
                FROM attempt t JOIN assessment a ON a.id = t.assessment_id
                WHERE t.id = ? AND t.student_id = ?""", attemptId, student);
        if (rows.isEmpty()) {
            throw ApiException.notFound("Attempt not found.");
        }
        Map<String, Object> t = rows.get(0);
        if ("in_progress".equals(t.get("status"))) {
            throw ApiException.conflict("Submit the attempt to see its result.", Map.of());
        }
        Instant started = ((Timestamp) t.get("started_at")).toInstant();
        Instant submitted = ((Timestamp) t.get("submitted_at")).toInstant();

        Map<String, int[]> topics = new LinkedHashMap<>();
        List<AnswerReview> reviews = new ArrayList<>();
        int[] totals = new int[2];
        jdbc.query("""
                SELECT q.id, q.text, q.type, q.topic, q.explanation, q.options::text AS options, q.numeric_answer,
                       q.tolerance, q.accepted_answers::text AS accepted, aq.marks, ans.response::text AS response,
                       ans.correct, ans.awarded
                FROM assessment_question aq JOIN question q ON q.id = aq.question_id
                LEFT JOIN answer ans ON ans.attempt_id = ? AND ans.question_id = aq.question_id
                WHERE aq.assessment_id = ? ORDER BY aq.position""", rs -> {
            List<String> response = rs.getString("response") == null ? List.of()
                    : json.readValue(rs.getString("response"), STRINGS);
            BigDecimal awarded = rs.getBigDecimal("awarded");
            Boolean correct = rs.getObject("correct") == null ? null : rs.getBoolean("correct");
            String topic = rs.getString("topic");
            if (awarded != null) {
                int[] counts = topics.computeIfAbsent(topic, k -> new int[2]);
                counts[1]++;
                totals[1]++;
                if (Boolean.TRUE.equals(correct)) {
                    counts[0]++;
                    totals[0]++;
                }
            }
            List<String> accepted = rs.getString("accepted") == null ? List.of()
                    : json.readValue(rs.getString("accepted"), STRINGS);
            reviews.add(new AnswerReview(rs.getObject("id", UUID.class), rs.getString("text"), rs.getString("type"),
                    response.isEmpty() ? null : String.join("; ", response), Scoring.describeCorrect(key(rs), accepted),
                    correct, awarded, rs.getBigDecimal("marks"), rs.getString("explanation")));
        }, attemptId, t.get("assessment_id"));

        List<TopicScore> topicScores = topics.entrySet().stream()
                .map(e -> new TopicScore(e.getKey(), e.getValue()[0], e.getValue()[1])).toList();
        List<RecommendedPractice> recommended = topicScores.stream()
                .filter(s -> s.total() > 0 && s.correct() < s.total() * WEAK_BELOW)
                .map(s -> new RecommendedPractice(s.topic(), "You got " + s.correct() + " of " + s.total()
                        + " right in " + s.topic() + ".", "/s/assessments")).toList();
        int accuracy = totals[1] == 0 ? 0 : (int) Math.round(100.0 * totals[0] / totals[1]);
        return new AttemptResult(attemptId, (UUID) t.get("assessment_id"), (String) t.get("title"),
                (BigDecimal) t.get("score"), (BigDecimal) t.get("max_score"), (Integer) t.get("pending_count"),
                accuracy, Duration.between(started, submitted).toSeconds(), "auto_submitted".equals(t.get("status")),
                topicScores, reviews, recommended);
    }

    /** Per topic: how the student did in each finished attempt, oldest first. Short answers not yet marked are left out. */
    @Transactional
    List<TopicProgress> progress(UUID student) {
        expireFor(student);
        Map<String, List<ProgressPoint>> byTopic = new LinkedHashMap<>();
        jdbc.query("""
                SELECT t.submitted_at, q.topic, sum(ans.awarded) AS got, sum(aq.marks) AS total
                FROM attempt t
                JOIN assessment_question aq ON aq.assessment_id = t.assessment_id
                JOIN question q ON q.id = aq.question_id
                JOIN answer ans ON ans.attempt_id = t.id AND ans.question_id = aq.question_id
                WHERE t.student_id = ? AND t.status <> 'in_progress' AND ans.awarded IS NOT NULL
                GROUP BY t.id, t.submitted_at, q.topic ORDER BY q.topic, t.submitted_at, t.id""", rs -> {
            BigDecimal total = rs.getBigDecimal("total");
            int percent = total.signum() == 0 ? 0
                    : rs.getBigDecimal("got").multiply(BigDecimal.valueOf(100)).divide(total, 0, RoundingMode.HALF_UP)
                            .intValue();
            byTopic.computeIfAbsent(rs.getString("topic"), k -> new ArrayList<>())
                    .add(new ProgressPoint(rs.getTimestamp("submitted_at").toInstant(), percent));
        }, student);
        List<TopicProgress> out = new ArrayList<>();
        byTopic.forEach((topic, history) -> {
            ProgressPoint last = history.get(history.size() - 1);
            Integer change = history.size() < 2 ? null : last.percent() - history.get(history.size() - 2).percent();
            out.add(new TopicProgress(topic, last.percent(), change, history.size(), last.at(), history));
        });
        // Weakest first: that is what a student should look at.
        out.sort((a, b) -> Integer.compare(a.latestPercent(), b.latestPercent()));
        return out;
    }

    @Transactional
    List<ScoreSummary> scores(UUID student, int limit) {
        expireFor(student);
        return jdbc.query("""
                SELECT a.title, t.id, t.submitted_at, t.score, t.max_score
                FROM attempt t JOIN assessment a ON a.id = t.assessment_id
                WHERE t.student_id = ? AND t.status <> 'in_progress'
                ORDER BY t.submitted_at DESC, t.id LIMIT ?""", (rs, i) -> {
            BigDecimal max = rs.getBigDecimal("max_score");
            int percent = max.signum() == 0 ? 0 : rs.getBigDecimal("score").multiply(BigDecimal.valueOf(100))
                    .divide(max, 0, RoundingMode.HALF_UP).intValue();
            return new ScoreSummary(rs.getString("title"), percent, rs.getTimestamp("submitted_at").toInstant(),
                    rs.getObject("id", UUID.class));
        }, student, limit);
    }
}
