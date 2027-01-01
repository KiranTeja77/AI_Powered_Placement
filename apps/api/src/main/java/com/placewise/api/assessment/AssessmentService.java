package com.placewise.api.assessment;

import com.placewise.api.assessment.AssessmentDtos.AssessmentDetail;
import com.placewise.api.assessment.AssessmentDtos.AssessmentRequest;
import com.placewise.api.assessment.AssessmentDtos.AssessmentRow;
import com.placewise.api.assessment.AssessmentDtos.AttemptRow;
import com.placewise.api.assessment.AssessmentDtos.PendingAnswer;
import com.placewise.api.assessment.AssessmentDtos.PickedQuestion;
import com.placewise.api.assessment.AssessmentDtos.ProctoringDto;
import com.placewise.api.assessment.AssessmentDtos.QuestionInAssessment;
import com.placewise.api.assessment.AssessmentDtos.SectionDto;
import com.placewise.api.common.ApiException;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.HashSet;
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
 * Tests built by teachers. A teacher sees and changes only the tests they made. A test can be edited
 * freely until students have attempted it; after that it is frozen, because the marks students got
 * depend on what the test contained.
 */
@Service
class AssessmentService {

    static final Set<String> TRACKS = Set.of("technical", "aptitude", "non_technical");

    private static final TypeReference<List<SectionDto>> SECTIONS = new TypeReference<>() {};
    private static final TypeReference<List<String>> STRINGS = new TypeReference<>() {};

    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final Clock clock;
    private final AttemptService attempts;

    AssessmentService(JdbcTemplate jdbc, JsonMapper json, Clock clock, AttemptService attempts) {
        this.jdbc = jdbc;
        this.json = json;
        this.clock = clock;
        this.attempts = attempts;
    }

    @Transactional(readOnly = true)
    List<AssessmentRow> list(UUID me) {
        return jdbc.query("""
                SELECT a.id, a.title, a.track, coalesce(d.name, 'All departments') AS department, a.starts_at,
                       a.ends_at, a.duration_minutes, a.total_marks, a.published,
                       (SELECT count(*) FROM assessment_question aq WHERE aq.assessment_id = a.id) AS questions,
                       (SELECT count(*) FROM attempt t WHERE t.assessment_id = a.id) AS attempts
                FROM assessment a LEFT JOIN department d ON d.id = a.department_id
                WHERE a.created_by = ? ORDER BY a.starts_at DESC, a.id
                """, (rs, i) -> new AssessmentRow(rs.getObject("id", UUID.class), rs.getString("title"),
                rs.getString("track"), rs.getString("department"), rs.getTimestamp("starts_at").toInstant(),
                rs.getTimestamp("ends_at").toInstant(), rs.getInt("duration_minutes"), rs.getInt("questions"),
                rs.getBigDecimal("total_marks"), rs.getBoolean("published"), rs.getInt("attempts")), me);
    }

    @Transactional(readOnly = true)
    AssessmentDetail get(UUID me, UUID id) {
        List<AssessmentDetail> found = jdbc.query("""
                SELECT a.*, a.sections::text AS sections_json, a.proctoring::text AS proctoring_json,
                       coalesce(d.name, 'All departments') AS department,
                       (SELECT count(*) FROM attempt t WHERE t.assessment_id = a.id) AS attempt_count
                FROM assessment a LEFT JOIN department d ON d.id = a.department_id
                WHERE a.id = ? AND a.created_by = ?
                """, (rs, i) -> {
            int attemptCount = rs.getInt("attempt_count");
            return new AssessmentDetail(rs.getObject("id", UUID.class), rs.getString("title"), rs.getString("track"),
                    rs.getObject("department_id", UUID.class), rs.getString("department"),
                    rs.getInt("duration_minutes"), rs.getBigDecimal("total_marks"),
                    rs.getTimestamp("starts_at").toInstant(), rs.getTimestamp("ends_at").toInstant(),
                    json.readValue(rs.getString("sections_json"), SECTIONS), questionsOf(id),
                    json.readValue(rs.getString("proctoring_json"), ProctoringDto.class), rs.getInt("max_attempts"),
                    rs.getBoolean("published"), attemptCount, attemptCount == 0);
        }, id, me);
        if (found.isEmpty()) {
            throw ApiException.notFound("Assessment not found.");
        }
        return found.get(0);
    }

    private List<QuestionInAssessment> questionsOf(UUID assessmentId) {
        return jdbc.query("""
                SELECT q.id, q.text, q.topic, q.type, aq.section_id, aq.marks
                FROM assessment_question aq JOIN question q ON q.id = aq.question_id
                WHERE aq.assessment_id = ? ORDER BY aq.position
                """, (rs, i) -> new QuestionInAssessment(rs.getObject("id", UUID.class), rs.getString("text"),
                rs.getString("topic"), rs.getString("type"), rs.getString("section_id"), rs.getBigDecimal("marks")),
                assessmentId);
    }

    @Transactional
    AssessmentDetail create(UUID me, AssessmentRequest request) {
        check(request);
        UUID id = jdbc.queryForObject("""
                INSERT INTO assessment (title, track, department_id, duration_minutes, starts_at, ends_at,
                    total_marks, sections, proctoring, max_attempts, created_by, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?::jsonb, ?, ?, ?, ?) RETURNING id
                """, UUID.class, request.title().trim(), request.track(), request.departmentId(),
                request.durationMinutes(), Timestamp.from(request.startsAt()), Timestamp.from(request.endsAt()),
                request.totalMarks(), json.writeValueAsString(request.sections()),
                json.writeValueAsString(request.proctoring()), request.maxAttempts() == null ? 1 : request.maxAttempts(),
                me, Timestamp.from(clock.instant()), Timestamp.from(clock.instant()));
        replaceQuestions(id, request.questions());
        return get(me, id);
    }

    @Transactional
    AssessmentDetail update(UUID me, UUID id, AssessmentRequest request) {
        AssessmentDetail existing = get(me, id);
        requireUntouched(existing);
        check(request);
        jdbc.update("""
                UPDATE assessment SET title = ?, track = ?, department_id = ?, duration_minutes = ?, starts_at = ?,
                    ends_at = ?, total_marks = ?, sections = ?::jsonb, proctoring = ?::jsonb, max_attempts = ?,
                    updated_at = ? WHERE id = ?
                """, request.title().trim(), request.track(), request.departmentId(), request.durationMinutes(),
                Timestamp.from(request.startsAt()), Timestamp.from(request.endsAt()), request.totalMarks(),
                json.writeValueAsString(request.sections()), json.writeValueAsString(request.proctoring()),
                request.maxAttempts() == null ? 1 : request.maxAttempts(), Timestamp.from(clock.instant()), id);
        replaceQuestions(id, request.questions());
        // An edited test that was published has to pass the publishing checks again.
        if (existing.published()) {
            checkPublishable(get(me, id));
        }
        return get(me, id);
    }

    @Transactional
    AssessmentDetail publish(UUID me, UUID id) {
        AssessmentDetail existing = get(me, id);
        checkPublishable(existing);
        jdbc.update("UPDATE assessment SET published = true, updated_at = ? WHERE id = ?",
                Timestamp.from(clock.instant()), id);
        return get(me, id);
    }

    @Transactional
    AssessmentDetail unpublish(UUID me, UUID id) {
        AssessmentDetail existing = get(me, id);
        requireUntouched(existing);
        jdbc.update("UPDATE assessment SET published = false, updated_at = ? WHERE id = ?",
                Timestamp.from(clock.instant()), id);
        return get(me, id);
    }

    @Transactional
    void delete(UUID me, UUID id) {
        requireUntouched(get(me, id));
        jdbc.update("DELETE FROM assessment WHERE id = ?", id);
    }

    private void requireUntouched(AssessmentDetail assessment) {
        if (assessment.attempts() > 0) {
            throw ApiException.conflict("Students have already attempted this assessment, so it can no longer "
                    + "change.", Map.of());
        }
    }

    private void check(AssessmentRequest r) {
        Map<String, String> errors = new LinkedHashMap<>();
        if (!TRACKS.contains(r.track())) {
            errors.put("track", "Choose a track");
        }
        if (!r.endsAt().isAfter(r.startsAt())) {
            errors.put("endsAt", "The window must close after it opens");
        }
        if (r.totalMarks().signum() <= 0) {
            errors.put("totalMarks", "Total marks must be more than 0");
        }
        if (r.departmentId() != null && Boolean.FALSE.equals(jdbc.queryForObject(
                "SELECT EXISTS (SELECT 1 FROM department WHERE id = ?)", Boolean.class, r.departmentId()))) {
            errors.put("departmentId", "Select a department");
        }
        Set<String> sectionIds = new HashSet<>();
        Set<String> sectionNames = new HashSet<>();
        for (SectionDto section : r.sections()) {
            if (!sectionIds.add(section.id()) || !sectionNames.add(section.name().trim().toLowerCase())) {
                errors.put("sections", "Section names must be different");
            }
        }
        Set<UUID> seen = new HashSet<>();
        for (PickedQuestion picked : r.questions()) {
            if (!sectionIds.contains(picked.sectionId())) {
                errors.put("questions", "Each question must sit in one of the sections");
            }
            if (!seen.add(picked.questionId())) {
                errors.put("questions", "A question can be picked only once");
            }
            if (picked.marks().signum() <= 0 || picked.marks().compareTo(BigDecimal.valueOf(100)) > 0) {
                errors.put("questions", "Marks for each question must be more than 0 and at most 100");
            }
        }
        if (!seen.isEmpty()) {
            Integer known = jdbc.queryForObject("SELECT count(*) FROM question WHERE id = ANY (?) AND status <> 'retired'",
                    Integer.class, (Object) seen.toArray(new UUID[0]));
            if (known == null || known != seen.size()) {
                errors.put("questions", "Some picked questions do not exist or are retired");
            }
            BigDecimal sum = r.questions().stream().map(PickedQuestion::marks).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (sum.compareTo(r.totalMarks()) != 0) {
                errors.put("totalMarks", "Total marks is " + r.totalMarks().stripTrailingZeros().toPlainString()
                        + ", but the picked questions add up to " + sum.stripTrailingZeros().toPlainString());
            }
        }
        if (!errors.isEmpty()) {
            throw ApiException.invalid("Some fields need attention.", errors);
        }
    }

    private void checkPublishable(AssessmentDetail a) {
        Map<String, String> errors = new LinkedHashMap<>();
        if (a.questions().isEmpty()) {
            errors.put("questions", "Pick at least one question before publishing");
        }
        BigDecimal sum = a.questions().stream().map(QuestionInAssessment::marks).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (!a.questions().isEmpty() && sum.compareTo(a.totalMarks()) != 0) {
            errors.put("totalMarks", "Total marks must equal what the picked questions add up to");
        }
        if (a.questions().stream().anyMatch(q -> q.type().equals("coding"))) {
            Boolean codingOn = jdbc.query("SELECT enabled FROM feature_flag WHERE key = 'coding.in_assessments'",
                    rs -> rs.next() ? rs.getBoolean(1) : false);
            Integer unlinked = jdbc.queryForObject("""
                    SELECT count(*) FROM assessment_question aq JOIN question q ON q.id = aq.question_id
                    WHERE aq.assessment_id = ? AND q.type = 'coding' AND q.problem_id IS NULL""", Integer.class, a.id());
            if (!Boolean.TRUE.equals(codingOn)) {
                errors.put("questions", "Coding in mock tests is switched off");
            } else if (unlinked != null && unlinked > 0) {
                errors.put("questions", "Every coding question needs a practice problem to solve");
            }
        }
        Integer notApproved = jdbc.queryForObject("""
                SELECT count(*) FROM assessment_question aq JOIN question q ON q.id = aq.question_id
                WHERE aq.assessment_id = ? AND q.status <> 'approved'""", Integer.class, a.id());
        if (notApproved != null && notApproved > 0) {
            errors.put("questions", "Every picked question must be approved before publishing");
        }
        if (!errors.isEmpty()) {
            throw ApiException.invalid("This assessment cannot be published yet.", errors);
        }
    }

    private void replaceQuestions(UUID assessmentId, List<PickedQuestion> questions) {
        jdbc.update("DELETE FROM assessment_question WHERE assessment_id = ?", assessmentId);
        int position = 0;
        for (PickedQuestion q : questions) {
            jdbc.update("INSERT INTO assessment_question (assessment_id, question_id, section_id, position, marks) "
                    + "VALUES (?, ?, ?, ?, ?)", assessmentId, q.questionId(), q.sectionId(), position++, q.marks());
        }
    }

    @Transactional(readOnly = true)
    List<AttemptRow> attemptsOf(UUID me, UUID id) {
        get(me, id);
        return jdbc.query("""
                SELECT t.id, u.full_name, s.roll_no, t.attempt_no, t.status, t.started_at, t.submitted_at, t.score,
                       t.max_score, t.pending_count
                FROM attempt t JOIN app_user u ON u.id = t.student_id JOIN student s ON s.user_id = u.id
                WHERE t.assessment_id = ? ORDER BY t.started_at DESC, t.id
                """, (rs, i) -> new AttemptRow(rs.getObject("id", UUID.class), rs.getString("full_name"),
                rs.getString("roll_no"), rs.getInt("attempt_no"), rs.getString("status"),
                rs.getTimestamp("started_at").toInstant(),
                rs.getTimestamp("submitted_at") == null ? null : rs.getTimestamp("submitted_at").toInstant(),
                rs.getBigDecimal("score"), rs.getBigDecimal("max_score"), rs.getInt("pending_count")), id);
    }

    /** The short answers of finished attempts that nobody has marked yet. */
    @Transactional(readOnly = true)
    List<PendingAnswer> pending(UUID me, UUID id) {
        get(me, id);
        return jdbc.query("""
                SELECT t.id AS attempt_id, q.id AS question_id, u.full_name, s.roll_no, q.text, ans.response::text AS response,
                       q.accepted_answers::text AS accepted, aq.marks, q.explanation
                FROM answer ans
                JOIN attempt t ON t.id = ans.attempt_id
                JOIN assessment_question aq ON aq.assessment_id = t.assessment_id AND aq.question_id = ans.question_id
                JOIN question q ON q.id = ans.question_id
                JOIN app_user u ON u.id = t.student_id JOIN student s ON s.user_id = u.id
                WHERE t.assessment_id = ? AND t.status <> 'in_progress' AND ans.awarded IS NULL
                ORDER BY t.submitted_at, u.full_name, aq.position
                """, (rs, i) -> new PendingAnswer(rs.getObject("attempt_id", UUID.class),
                rs.getObject("question_id", UUID.class), rs.getString("full_name"), rs.getString("roll_no"),
                rs.getString("text"), json.readValue(rs.getString("response"), STRINGS),
                rs.getString("accepted") == null ? List.of() : json.readValue(rs.getString("accepted"), STRINGS),
                rs.getBigDecimal("marks"), rs.getString("explanation")), id);
    }

    @Transactional
    void mark(UUID me, UUID attemptId, UUID questionId, BigDecimal awarded) {
        Map<String, Object> row;
        List<Map<String, Object>> found = jdbc.queryForList("""
                SELECT a.id AS assessment_id, aq.marks, t.status
                FROM attempt t JOIN assessment a ON a.id = t.assessment_id
                JOIN assessment_question aq ON aq.assessment_id = a.id AND aq.question_id = ?
                WHERE t.id = ? AND a.created_by = ?""", questionId, attemptId, me);
        if (found.isEmpty()) {
            throw ApiException.notFound("Answer not found.");
        }
        row = found.get(0);
        BigDecimal marks = (BigDecimal) row.get("marks");
        if ("in_progress".equals(row.get("status"))) {
            throw ApiException.conflict("The attempt has not been submitted yet.", Map.of());
        }
        if (awarded.compareTo(marks) > 0) {
            throw ApiException.invalid("Marks cannot be more than the question carries.",
                    Map.of("awarded", "Use " + marks.stripTrailingZeros().toPlainString() + " or fewer"));
        }
        String type = jdbc.queryForObject("SELECT type FROM question WHERE id = ?", String.class, questionId);
        if (!"short_answer".equals(type) && !"coding".equals(type)) {
            throw ApiException.conflict("Only short answers are marked by hand.", Map.of());
        }
        int updated = jdbc.update("UPDATE answer SET awarded = ?, correct = ?, graded_by = ? "
                + "WHERE attempt_id = ? AND question_id = ?", awarded, awarded.compareTo(marks) >= 0, me, attemptId,
                questionId);
        if (updated == 0) {
            throw ApiException.notFound("Answer not found.");
        }
        attempts.recompute(attemptId);
    }
}
