package com.placewise.api.assessment;

import com.placewise.api.assessment.ProctoringDtos.EventRequest;
import com.placewise.api.assessment.ProctoringDtos.EventResult;
import com.placewise.api.assessment.ProctoringDtos.Exemption;
import com.placewise.api.assessment.ProctoringDtos.ExemptionRequest;
import com.placewise.api.assessment.ProctoringDtos.Heartbeat;
import com.placewise.api.assessment.ProctoringDtos.MyEvents;
import com.placewise.api.assessment.ProctoringDtos.ProctorAttemptDetail;
import com.placewise.api.assessment.ProctoringDtos.ProctorAttemptRow;
import com.placewise.api.assessment.ProctoringDtos.ProctorEvent;
import com.placewise.api.assessment.ProctoringDtos.ReviewRequest;
import com.placewise.api.common.ApiException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * What happens around a test besides answering it: which browser tab holds an attempt, the events the
 * browser reports, the warnings they use up, exemptions, and the reports a teacher reads.
 *
 * <p>An event is a type, a time and a question number, nothing else, and none of it is logged. The camera
 * checks run in the student's browser; nothing they see ever reaches this class.
 */
@Service
class ProctoringService {

    /** A tab that has not been heard from for this long no longer counts as "open somewhere else". */
    static final Duration STALE_SESSION = Duration.ofSeconds(90);

    private static final int MAX_EVENTS = 500;
    private static final Duration SAME_EVENT_GAP = Duration.ofSeconds(1);
    private static final Duration CAMERA_EVENT_GAP = Duration.ofSeconds(5);
    /** Switching tabs fires a blur and then a tab_hidden; the second is not a second warning. */
    private static final Duration SHADOW = Duration.ofSeconds(2);

    /** Events that use up a warning. */
    private static final Set<String> COUNTED = Set.of("window_blur", "tab_hidden", "fullscreen_exit",
            "copy_attempt", "paste_attempt", "context_menu", "no_face", "multiple_faces", "face_away", "camera_lost");
    /** Events the browser may report that are only written down. */
    private static final Set<String> NOTED = Set.of("tab_visible", "window_focus", "fullscreen_enter");
    /**
     * The events a teacher counts: the ones that use a warning, plus a second session. Consent, a denied
     * camera, returning to the tab or full screen and the like stay in the timeline but are not counted,
     * so a calm attempt shows zero events.
     */
    private static final Set<String> INTEGRITY = Stream.concat(COUNTED.stream(), Stream.of("second_session"))
            .collect(Collectors.toUnmodifiableSet());
    private static final String INTEGRITY_SQL = INTEGRITY.stream().sorted().map(t -> "'" + t + "'")
            .collect(Collectors.joining(", ", "(", ")"));
    private static final Set<String> CAMERA = Set.of("no_face", "multiple_faces", "face_away", "camera_lost");

    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final AttemptService attempts;

    ProctoringService(JdbcTemplate jdbc, Clock clock, AttemptService attempts) {
        this.jdbc = jdbc;
        this.clock = clock;
        this.attempts = attempts;
    }

    // ---- which tab holds the attempt ---------------------------------------------------------------

    /** Makes this tab the one that holds the attempt. A tab that held it until now is paused. */
    @Transactional
    Heartbeat claim(UUID student, UUID attemptId, UUID session) {
        Map<String, Object> row = lock(student, attemptId);
        if (!"in_progress".equals(row.get("status"))) {
            return closed(row);
        }
        Instant now = clock.instant();
        UUID current = (UUID) row.get("session_id");
        Timestamp seen = (Timestamp) row.get("session_seen_at");
        if (current != null && !current.equals(session) && seen != null
                && now.isBefore(seen.toInstant().plus(STALE_SESSION))) {
            jdbc.update("INSERT INTO attempt_event (attempt_id, type, occurred_at, counted) "
                    + "VALUES (?, 'second_session', ?, false)", attemptId, Timestamp.from(now));
        }
        jdbc.update("UPDATE attempt SET session_id = ?, session_seen_at = ? WHERE id = ?", session,
                Timestamp.from(now), attemptId);
        return open(row, true);
    }

    /** Says whether this tab still holds the attempt, and what the server thinks of the clock. */
    @Transactional
    Heartbeat heartbeat(UUID student, UUID attemptId, UUID session) {
        Map<String, Object> row = lock(student, attemptId);
        if ("in_progress".equals(row.get("status"))) {
            attempts.finalizeIfExpired(attemptId);
            row = lock(student, attemptId);
        }
        if (!"in_progress".equals(row.get("status"))) {
            return closed(row);
        }
        UUID current = (UUID) row.get("session_id");
        boolean active = current == null || current.equals(session);
        if (active) {
            jdbc.update("UPDATE attempt SET session_seen_at = ? WHERE id = ?", Timestamp.from(clock.instant()),
                    attemptId);
        }
        return open(row, active);
    }

    private Heartbeat open(Map<String, Object> row, boolean active) {
        return new Heartbeat(active, (String) row.get("status"), ((Timestamp) row.get("deadline_at")).toInstant(),
                clock.instant(), (Integer) row.get("warnings"));
    }

    private Heartbeat closed(Map<String, Object> row) {
        return new Heartbeat(false, (String) row.get("status"), ((Timestamp) row.get("deadline_at")).toInstant(),
                clock.instant(), (Integer) row.get("warnings"));
    }

    private Map<String, Object> lock(UUID student, UUID attemptId) {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT t.status, t.deadline_at, t.proctoring_level, t.warnings, t.session_id, t.session_seen_at,
                       t.assessment_id, a.proctoring->>'warningThreshold' AS warning_limit,
                       a.proctoring->>'autoSubmit' AS auto_submit
                FROM attempt t JOIN assessment a ON a.id = t.assessment_id
                WHERE t.id = ? AND t.student_id = ? FOR UPDATE OF t""", attemptId, student);
        if (rows.isEmpty()) {
            throw ApiException.notFound("Attempt not found.");
        }
        return rows.get(0);
    }

    // ---- events and warnings -----------------------------------------------------------------------

    @Transactional
    EventResult record(UUID student, UUID attemptId, UUID session, EventRequest request) {
        Map<String, Object> row = lock(student, attemptId);
        int limit = warningLimit(row);
        int warnings = (Integer) row.get("warnings");
        if (!"in_progress".equals(row.get("status"))) {
            throw closedAttempt();
        }
        Instant now = clock.instant();
        if (now.isAfter(((Timestamp) row.get("deadline_at")).toInstant().plus(AttemptService.GRACE))) {
            attempts.finalizeIfExpired(attemptId);
            throw closedAttempt();
        }
        String level = (String) row.get("proctoring_level");
        if (level.equals("off")) {
            throw new ApiException(HttpStatus.CONFLICT, "not_proctored", "This test is not proctored.", Map.of(),
                    null);
        }
        UUID current = (UUID) row.get("session_id");
        if (current != null && !current.equals(session)) {
            throw AttemptService.sessionReplaced();
        }
        String type = request.type();
        boolean known = COUNTED.contains(type) || NOTED.contains(type);
        if (!known || (CAMERA.contains(type) && !level.equals("strict"))) {
            throw ApiException.badRequest("unknown_event", "That event type is not used by this test.");
        }
        Instant last = jdbc.query("SELECT max(occurred_at) FROM attempt_event WHERE attempt_id = ? AND type = ?",
                rs -> rs.next() && rs.getTimestamp(1) != null ? rs.getTimestamp(1).toInstant() : null, attemptId,
                type);
        Duration gap = CAMERA.contains(type) ? CAMERA_EVENT_GAP : SAME_EVENT_GAP;
        Integer total = jdbc.queryForObject("SELECT count(*) FROM attempt_event WHERE attempt_id = ?", Integer.class,
                attemptId);
        if ((last != null && now.isBefore(last.plus(gap))) || (total != null && total >= MAX_EVENTS)) {
            return new EventResult(false, warnings, limit, false, "in_progress");
        }
        boolean counted = COUNTED.contains(type);
        if (counted && type.equals("tab_hidden") && blurJustBefore(attemptId, now)) {
            counted = false;
        }
        jdbc.update("INSERT INTO attempt_event (attempt_id, type, question_no, occurred_at, counted) "
                + "VALUES (?, ?, ?, ?, ?)", attemptId, type, request.questionNo(), Timestamp.from(now), counted);
        if (!counted) {
            return new EventResult(false, warnings, limit, false, "in_progress");
        }
        warnings++;
        jdbc.update("UPDATE attempt SET warnings = ? WHERE id = ?", warnings, attemptId);
        boolean autoSubmit = Boolean.parseBoolean((String) row.get("auto_submit"));
        if (autoSubmit && warnings >= limit) {
            attempts.finalizeAttempt(attemptId);
            jdbc.update("UPDATE attempt SET status = 'auto_submitted', auto_reason = 'warnings' WHERE id = ?",
                    attemptId);
            return new EventResult(true, warnings, limit, true, "auto_submitted");
        }
        return new EventResult(true, warnings, limit, false, "in_progress");
    }

    private boolean blurJustBefore(UUID attemptId, Instant now) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM attempt_event WHERE attempt_id = ? "
                + "AND type = 'window_blur' AND counted AND occurred_at > ?", Integer.class, attemptId,
                Timestamp.from(now.minus(SHADOW)));
        return n != null && n > 0;
    }

    private static int warningLimit(Map<String, Object> row) {
        String raw = (String) row.get("warning_limit");
        return raw == null ? 5 : Integer.parseInt(raw);
    }

    private static ApiException closedAttempt() {
        return new ApiException(HttpStatus.CONFLICT, "attempt_closed", "This attempt is already closed.", Map.of(),
                null);
    }

    /** A student's own events, once the attempt is over. */
    @Transactional
    MyEvents mine(UUID student, UUID attemptId) {
        Map<String, Object> row = lock(student, attemptId);
        if ("in_progress".equals(row.get("status"))) {
            throw ApiException.conflict("Your events are shown once the attempt is over.", Map.of());
        }
        return new MyEvents((String) row.get("proctoring_level"), (Integer) row.get("warnings"), warningLimit(row),
                "auto_submitted".equals(row.get("status")) && hasReason(attemptId, "warnings"), events(attemptId));
    }

    private boolean hasReason(UUID attemptId, String reason) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM attempt WHERE id = ? AND auto_reason = ?",
                Integer.class, attemptId, reason);
        return n != null && n > 0;
    }

    private List<ProctorEvent> events(UUID attemptId) {
        return jdbc.query("SELECT id, type, occurred_at, question_no, counted FROM attempt_event "
                + "WHERE attempt_id = ? ORDER BY occurred_at, id", (rs, i) -> new ProctorEvent(
                rs.getObject("id", UUID.class), rs.getString("type"), rs.getTimestamp("occurred_at").toInstant(),
                (Integer) rs.getObject("question_no"), rs.getBoolean("counted")), attemptId);
    }

    // ---- exemptions ---------------------------------------------------------------------------------

    @Transactional
    List<Exemption> exemptions(UUID teacher, UUID assessmentId) {
        own(teacher, assessmentId);
        return jdbc.query("""
                SELECT e.student_id, u.full_name, u.email, e.extra_minutes, e.no_camera, e.note, e.created_at
                FROM proctoring_exemption e JOIN app_user u ON u.id = e.student_id
                WHERE e.assessment_id = ? ORDER BY u.full_name, e.student_id""", (rs, i) -> new Exemption(
                rs.getObject("student_id", UUID.class), rs.getString("full_name"), rs.getString("email"),
                rs.getInt("extra_minutes"), rs.getBoolean("no_camera"), rs.getString("note"),
                rs.getTimestamp("created_at").toInstant()), assessmentId);
    }

    /** Gives one student extra time and/or no camera. Extra time also reaches an attempt already open. */
    @Transactional
    Exemption exempt(UUID teacher, UUID assessmentId, ExemptionRequest request) {
        own(teacher, assessmentId);
        List<UUID> found = jdbc.queryForList("SELECT id FROM app_user WHERE lower(email) = lower(?) "
                + "AND role = 'STUDENT'", UUID.class, request.studentEmail().trim());
        if (found.isEmpty()) {
            throw ApiException.invalid("No student has that email address.",
                    Map.of("studentEmail", "No student has that email address"));
        }
        if (request.extraMinutes() == 0 && !request.noCamera()) {
            throw ApiException.invalid("Give extra time, no camera, or both.",
                    Map.of("extraMinutes", "Give extra time, no camera, or both"));
        }
        UUID student = found.get(0);
        jdbc.update("""
                INSERT INTO proctoring_exemption (assessment_id, student_id, extra_minutes, no_camera, note, created_by)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT (assessment_id, student_id) DO UPDATE SET extra_minutes = EXCLUDED.extra_minutes,
                    no_camera = EXCLUDED.no_camera, note = EXCLUDED.note, created_by = EXCLUDED.created_by
                """, assessmentId, student, request.extraMinutes(), request.noCamera(), blankToNull(request.note()),
                teacher);
        // An attempt already open keeps its start; only its deadline moves, by the difference.
        jdbc.update("""
                UPDATE attempt SET deadline_at = deadline_at + make_interval(mins => ?::int - extra_minutes),
                    extra_minutes = ?, exempt = true
                WHERE assessment_id = ? AND student_id = ? AND status = 'in_progress'
                """, request.extraMinutes(), request.extraMinutes(), assessmentId, student);
        return exemptions(teacher, assessmentId).stream().filter(e -> e.studentId().equals(student)).findFirst()
                .orElseThrow();
    }

    @Transactional
    void removeExemption(UUID teacher, UUID assessmentId, UUID student) {
        own(teacher, assessmentId);
        if (jdbc.update("DELETE FROM proctoring_exemption WHERE assessment_id = ? AND student_id = ?", assessmentId,
                student) == 0) {
            throw ApiException.notFound("Exemption not found.");
        }
    }

    private void own(UUID teacher, UUID assessmentId) {
        Integer n = jdbc.queryForObject("SELECT count(*) FROM assessment WHERE id = ? AND created_by = ?",
                Integer.class, assessmentId, teacher);
        if (n == null || n == 0) {
            throw ApiException.notFound("Assessment not found.");
        }
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    // ---- the teacher's report -----------------------------------------------------------------------

    private static final String ROW_SQL = """
            SELECT t.id, t.assessment_id, a.title, u.full_name, s.roll_no, t.proctoring_level, t.warnings,
                   a.proctoring->>'warningThreshold' AS warning_limit, t.status, t.exempt, t.started_at,
                   (SELECT count(*) FROM attempt_event e WHERE e.attempt_id = t.id
                                                   AND e.type IN %s) AS events,
                   r.outcome
            FROM attempt t JOIN assessment a ON a.id = t.assessment_id
            JOIN app_user u ON u.id = t.student_id JOIN student s ON s.user_id = t.student_id
            LEFT JOIN attempt_review r ON r.attempt_id = t.id
            WHERE a.created_by = ?""".formatted(INTEGRITY_SQL);

    private ProctorAttemptRow row(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new ProctorAttemptRow(rs.getObject("id", UUID.class), rs.getObject("assessment_id", UUID.class),
                rs.getString("title"), rs.getString("full_name"), rs.getString("roll_no"),
                rs.getString("proctoring_level"), rs.getInt("warnings"),
                rs.getString("warning_limit") == null ? 5 : Integer.parseInt(rs.getString("warning_limit")),
                rs.getInt("events"), "auto_submitted".equals(rs.getString("status")) && autoByWarnings(rs),
                rs.getBoolean("exempt"), rs.getString("status"), rs.getString("outcome"),
                rs.getTimestamp("started_at").toInstant());
    }

    private boolean autoByWarnings(java.sql.ResultSet rs) throws java.sql.SQLException {
        return hasReason(rs.getObject("id", UUID.class), "warnings");
    }

    /** Attempts of a teacher's tests that were proctored or have events, newest first. */
    @Transactional
    List<ProctorAttemptRow> attemptsOf(UUID teacher, UUID assessmentId) {
        String filter = assessmentId == null ? "" : " AND t.assessment_id = ?";
        Object[] args = assessmentId == null ? new Object[] {teacher} : new Object[] {teacher, assessmentId};
        return jdbc.query(ROW_SQL + filter + " AND (t.proctoring_level <> 'off' OR EXISTS (SELECT 1 FROM "
                + "attempt_event e WHERE e.attempt_id = t.id)) ORDER BY t.started_at DESC, t.id LIMIT 500",
                (rs, i) -> row(rs), args);
    }

    @Transactional
    ProctorAttemptDetail detail(UUID teacher, UUID attemptId) {
        List<ProctorAttemptRow> found = jdbc.query(ROW_SQL + " AND t.id = ?", (rs, i) -> row(rs), teacher, attemptId);
        if (found.isEmpty()) {
            throw ApiException.notFound("Attempt not found.");
        }
        List<ProctorEvent> events = events(attemptId);
        Map<String, Integer> counts = new LinkedHashMap<>();
        events.stream().filter(e -> INTEGRITY.contains(e.type())).forEach(e -> counts.merge(e.type(), 1, Integer::sum));
        String reason = jdbc.queryForObject("SELECT auto_reason FROM attempt WHERE id = ?", String.class, attemptId);
        String note = jdbc.query("SELECT note FROM attempt_review WHERE attempt_id = ?",
                rs -> rs.next() ? rs.getString(1) : null, attemptId);
        return new ProctorAttemptDetail(found.get(0), reason, note, events, counts);
    }

    @Transactional
    ProctorAttemptDetail review(UUID teacher, UUID attemptId, ReviewRequest request) {
        detail(teacher, attemptId);
        jdbc.update("""
                INSERT INTO attempt_review (attempt_id, outcome, note, reviewed_by) VALUES (?, ?, ?, ?)
                ON CONFLICT (attempt_id) DO UPDATE SET outcome = EXCLUDED.outcome, note = EXCLUDED.note,
                    reviewed_by = EXCLUDED.reviewed_by, reviewed_at = now()
                """, attemptId, request.outcome(), blankToNull(request.note()), teacher);
        return detail(teacher, attemptId);
    }
}
