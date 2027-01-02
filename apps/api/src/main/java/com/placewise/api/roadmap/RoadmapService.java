package com.placewise.api.roadmap;

import com.placewise.api.common.ApiException;
import com.placewise.api.feature.FeatureService;
import com.placewise.api.resume.AnalysisReader;
import com.placewise.api.resume.AnalysisResult.AnalysisGapItem;
import com.placewise.api.resume.AnalysisResult.AnalysisSuggestion;
import com.placewise.api.resume.AnalysisResult.RoleReadiness;
import com.placewise.api.resume.ResumeDtos.AnalysisDetail;
import com.placewise.api.resume.ResumeDtos.EffectiveSkill;
import com.placewise.api.roadmap.PlanModel.CodingTopic;
import com.placewise.api.roadmap.PlanModel.Fix;
import com.placewise.api.roadmap.PlanModel.Gap;
import com.placewise.api.roadmap.PlanModel.Input;
import com.placewise.api.roadmap.PlanModel.MockTest;
import com.placewise.api.roadmap.PlanModel.Plan;
import com.placewise.api.roadmap.PlanModel.Problem;
import com.placewise.api.roadmap.PlanModel.Settings;
import com.placewise.api.roadmap.PlanModel.Task;
import com.placewise.api.resume.AiServiceClient.NotesCall;
import com.placewise.api.resume.AiServiceClient.NotesTaskCall;
import com.placewise.api.roadmap.RoadmapDtos.Notes;
import com.placewise.api.roadmap.RoadmapDtos.NotesAnswer;
import com.placewise.api.roadmap.RoadmapDtos.Recommendation;
import com.placewise.api.roadmap.RoadmapDtos.RoadmapView;
import com.placewise.api.roadmap.RoadmapDtos.SetupRequest;
import com.placewise.api.roadmap.RoadmapDtos.TaskLink;
import com.placewise.api.roadmap.RoadmapDtos.TaskView;
import com.placewise.api.roadmap.RoadmapDtos.WeekView;
import java.sql.Array;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * A student's roadmap: builds the plan from their own data with the deterministic {@link Planner},
 * marks tasks done when the evidence appears, and re-plans. Every method takes the student's id from the
 * token, so one student never reaches another's plan.
 */
@Service
class RoadmapService {

    private static final int DEFAULT_WEEKS = 8;
    private static final int MAX_WEEKS = 26;
    private static final int RECOMMENDATIONS = 5;
    private static final int MAX_NOTE_TASKS = 200;
    private static final int BEST_FIT_ROLES = 3;

    private final JdbcTemplate jdbc;
    private final Planner planner;
    private final AnalysisReader analyses;
    private final FeatureService features;
    private final NotesService notes;
    private final JsonMapper json;
    private final Clock clock;

    RoadmapService(JdbcTemplate jdbc, SkillGuide guide, AnalysisReader analyses, FeatureService features,
            NotesService notes, JsonMapper json, Clock clock) {
        this.jdbc = jdbc;
        this.planner = new Planner(guide);
        this.analyses = analyses;
        this.features = features;
        this.notes = notes;
        this.json = json;
        this.clock = clock;
    }

    private record PlanRow(UUID id, int weeklyHours, LocalDate targetDate, LocalDate startsOn, UUID analysisId,
            Instant replannedAt, int unscheduled, String notes, Instant notesAt) {}

    // ---- reading ---------------------------------------------------------------------------------

    /** The plan with progress brought up to date, and re-planned once a new week has begun. */
    @Transactional
    RoadmapView view(UUID student) {
        PlanRow plan = plan(student).orElse(null);
        if (plan == null) {
            return RoadmapView.none();
        }
        syncProgress(student, plan);
        if (weekStart(plan.replannedAt().atZone(ZoneOffset.UTC).toLocalDate()).isBefore(weekStart(today()))) {
            replan(student, plan);
            plan = plan(student).orElseThrow();
        }
        return build(student, plan, true);
    }

    /** What a teacher may see once mentoring assigns students: the stored plan, changing nothing. */
    @Transactional(readOnly = true)
    RoadmapView readOnly(UUID student) {
        return plan(student).map(p -> build(student, p, false)).orElse(RoadmapView.none());
    }

    /** A teacher's view of one student's roadmap: only for a student assigned to that teacher. */
    @Transactional(readOnly = true)
    RoadmapView forFaculty(UUID faculty, UUID student) {
        if (!features.isOn("learning.roadmap")) {
            throw ApiException.notFound("Not found.");
        }
        Integer assigned = jdbc.queryForObject(
                "SELECT count(*) FROM faculty_assignment WHERE faculty_id = ? AND student_id = ?", Integer.class,
                faculty, student);
        if (assigned == null || assigned == 0) {
            // Same answer as for a student who does not exist, so the endpoint reveals nothing.
            throw ApiException.notFound("Student not found.");
        }
        return readOnly(student);
    }

    @Transactional
    List<Recommendation> recommendations(UUID student) {
        PlanRow plan = plan(student).orElse(null);
        if (plan == null) {
            return List.of();
        }
        syncProgress(student, plan);
        int current = currentWeek(plan);
        return tasks(plan.id()).stream().filter(t -> t.status().equals("planned") && t.week() <= current + 1)
                .sorted(java.util.Comparator.comparingInt((TaskRow t) -> t.week())
                        .thenComparing(java.util.Comparator.comparingDouble((TaskRow t) -> t.score()).reversed())
                        .thenComparingInt(TaskRow::position))
                .limit(RECOMMENDATIONS)
                .map(t -> new Recommendation(t.id(), t.kind(), t.title(), t.reason(), t.priority(), t.minutes(),
                        t.week(), t.week() < current, destination(t)))
                .toList();
    }

    // ---- writing ---------------------------------------------------------------------------------

    /** Creates the plan, or changes the hours and date of the one that exists and re-plans. */
    @Transactional
    RoadmapView setup(UUID student, SetupRequest request) {
        LocalDate today = today();
        LocalDate target = request.targetDate();
        if (target != null && (target.isBefore(today.plusDays(7)) || target.isAfter(today.plusWeeks(MAX_WEEKS)))) {
            throw ApiException.invalid("Some fields need attention.", Map.of("targetDate",
                    "Choose a date between one week and " + MAX_WEEKS + " weeks from today."));
        }
        AnalysisDetail analysis = analyses.latest(student).orElseThrow(() -> ApiException.invalid(
                "Analyze your resume first.", Map.of("analysis",
                        "The plan starts from your skill gaps. Analyze your resume first.")));
        Instant now = clock.instant();
        PlanRow existing = plan(student).orElse(null);
        if (existing == null) {
            jdbc.update("INSERT INTO roadmap_plan (student_id, weekly_hours, target_date, starts_on, analysis_id, "
                    + "generated_at, replanned_at) VALUES (?, ?, ?, ?, ?, ?, ?)", student, request.weeklyHours(),
                    target, weekStart(today(), true), analysis.id(), Timestamp.from(now), Timestamp.from(now));
            PlanRow created = plan(student).orElseThrow();
            replan(student, created);
        } else {
            jdbc.update("UPDATE roadmap_plan SET weekly_hours = ?, target_date = ? WHERE id = ?", request.weeklyHours(),
                    target, existing.id());
            replan(student, plan(student).orElseThrow());
        }
        return build(student, plan(student).orElseThrow(), true);
    }

    @Transactional
    RoadmapView replan(UUID student) {
        PlanRow plan = plan(student).orElseThrow(() -> ApiException.notFound("You have no roadmap yet."));
        syncProgress(student, plan);
        replan(student, plan);
        return build(student, plan(student).orElseThrow(), true);
    }

    @Transactional
    RoadmapView setDone(UUID student, UUID taskId, boolean done) {
        PlanRow plan = plan(student).orElseThrow(() -> ApiException.notFound("You have no roadmap yet."));
        TaskRow task = tasks(plan.id()).stream().filter(t -> t.id().equals(taskId)).findFirst()
                .orElseThrow(() -> ApiException.notFound("Task not found."));
        if (!done && "auto".equals(task.doneBy())) {
            throw ApiException.conflict("This task was marked done from your activity, so it cannot be unticked.",
                    Map.of());
        }
        jdbc.update("UPDATE roadmap_task SET status = ?, done_by = ?, done_at = ? WHERE id = ?",
                done ? "done" : "planned", done ? "manual" : null, done ? Timestamp.from(clock.instant()) : null, taskId);
        return build(student, plan, true);
    }

    /**
     * Asks for a summary and week tips on the tasks still to do. Not transactional on purpose: the
     * model can take many seconds and no database transaction should wait for it.
     */
    NotesAnswer notes(UUID student) {
        PlanRow plan = plan(student).orElseThrow(() -> ApiException.notFound("You have no roadmap yet."));
        if (!notes.available(student)) {
            return new NotesAnswer("disabled", build(student, plan, true));
        }
        List<NotesTaskCall> planned = tasks(plan.id()).stream().filter(t -> t.status().equals("planned"))
                .limit(MAX_NOTE_TASKS)
                .map(t -> new NotesTaskCall(t.id().toString(), t.week(), t.kind(), t.title(),
                        t.kind().equals("learn") || t.kind().equals("project") ? t.ref() : null))
                .toList();
        if (planned.isEmpty()) {
            return new NotesAnswer("nothing_to_note", build(student, plan, true));
        }
        var outcome = notes.generate(student, new NotesCall(planned, plan.weeklyHours()));
        if (outcome.notes() != null) {
            jdbc.update("UPDATE roadmap_plan SET notes = ?::jsonb, notes_at = ? WHERE id = ?",
                    notes.write(outcome.notes()), Timestamp.from(clock.instant()), plan.id());
        }
        return new NotesAnswer(outcome.status(), build(student, plan(student).orElseThrow(), true));
    }

    // ---- the plan --------------------------------------------------------------------------------

    /** Keeps what is done, drops the rest, and plans again from the student's data as it is now. */
    private void replan(UUID student, PlanRow plan) {
        AnalysisDetail analysis = analyses.latest(student).orElseThrow(() -> ApiException.invalid(
                "Analyze your resume first.", Map.of("analysis", "The plan starts from your skill gaps.")));
        List<TaskRow> all = tasks(plan.id());
        int current = Math.max(1, currentWeek(plan));
        Map<String, Integer> done = new HashMap<>();
        Map<String, Integer> missedWeek = new HashMap<>();
        int usedNow = 0;
        for (TaskRow t : all) {
            if (t.status().equals("done")) {
                done.merge(t.kind() + ":" + t.ref(), 1, Integer::sum);
                if (t.week() == current) {
                    usedNow += t.minutes();
                }
            } else if (t.week() < current) {
                missedWeek.putIfAbsent(t.kind() + ":" + t.ref(), t.week());
            }
        }
        jdbc.update("DELETE FROM roadmap_task WHERE plan_id = ? AND status = 'planned'", plan.id());

        int last = Math.max(current, horizon(plan));
        Settings settings = new Settings(plan.weeklyHours(), current, last, usedNow);
        Plan planned = planner.plan(inputs(student, analysis, settings, done));
        int maxPosition = all.stream().filter(t -> t.status().equals("done")).mapToInt(TaskRow::position).max().orElse(0);
        Map<Integer, Integer> next = new HashMap<>();
        for (TaskRow t : all) {
            if (t.status().equals("done")) {
                next.merge(t.week(), t.position(), Math::max);
            }
        }
        for (Task t : planned.tasks()) {
            int position = next.merge(t.week(), 1, Integer::sum);
            Integer moved = missedWeek.get(t.kind() + ":" + t.ref());
            jdbc.update("INSERT INTO roadmap_task (plan_id, week_no, position, kind, ref, title, reason, priority, "
                    + "score, minutes, links, moved_from) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?)",
                    plan.id(), t.week(), position, t.kind(), t.ref(), t.title(), t.reason(), t.priority(), t.score(),
                    t.minutes(), json.writeValueAsString(t.links()), moved);
        }
        jdbc.update("UPDATE roadmap_plan SET analysis_id = ?, replanned_at = ?, unscheduled = ?, notes = NULL, "
                + "notes_at = NULL WHERE id = ?", analysis.id(), Timestamp.from(clock.instant()),
                planned.unscheduled(), plan.id());
    }

    /**
     * The roles a plan is built for when the student saved no interests: the roles they picked for this
     * analysis, or, when they picked none, the three the resume fits best. Never every role in the
     * catalogue: a computer science student has no use for a plan for a civil engineer.
     */
    private static List<RoleReadiness> targeted(AnalysisDetail analysis, List<RoleReadiness> roles) {
        Set<String> picked = analysis.targetRoles() == null ? Set.of()
                : analysis.targetRoles().stream().map(t -> t.slug()).collect(Collectors.toSet());
        List<RoleReadiness> chosen = roles.stream().filter(r -> picked.contains(r.roleId())).toList();
        if (!chosen.isEmpty()) {
            return chosen;
        }
        return roles.stream().sorted(java.util.Comparator.comparingDouble(RoleReadiness::score).reversed())
                .limit(BEST_FIT_ROLES).toList();
    }

    private Input inputs(UUID student, AnalysisDetail analysis, Settings settings, Map<String, Integer> done) {
        Set<String> interests = new HashSet<>(jdbc.queryForList("SELECT r.slug FROM career_interest ci "
                + "JOIN job_role r ON r.id = ci.role_id WHERE ci.student_id = ?", String.class, student));
        List<RoleReadiness> roles = analysis.effective().roles();
        List<RoleReadiness> chosen = roles.stream().filter(r -> interests.contains(r.roleId())).toList();
        if (chosen.isEmpty()) {
            chosen = targeted(analysis, roles);
        }
        List<Gap> gaps = new ArrayList<>();
        for (RoleReadiness role : chosen) {
            for (AnalysisGapItem item : role.items()) {
                double size = switch (item.status()) {
                    case "missing" -> 1.0;
                    case "partial" -> 0.5;
                    case "matched" -> item.strength() < 1.0 && item.strength() > 0 ? 0.5 : 0.0;
                    default -> 0.0; // "possible" is not scored, so it is not planned either
                };
                if (size > 0) {
                    gaps.add(new Gap(item.skillId(), item.name(), item.importance(), size, List.of(role.name())));
                }
            }
        }
        Set<String> held = new HashSet<>();
        Set<String> applied = new HashSet<>();
        for (EffectiveSkill s : analysis.effective().skills()) {
            if (s.strength() > 0) {
                held.add(s.id());
            }
            if ("applied".equals(s.grade())) {
                applied.add(s.id());
            }
        }
        List<Problem> problems = new ArrayList<>();
        Map<String, int[]> coding = new LinkedHashMap<>();
        if (features.isOn("coding.practice")) {
            jdbc.query("""
                    SELECT p.id, p.title, p.difficulty, p.topics,
                           EXISTS (SELECT 1 FROM coding_submission s WHERE s.problem_id = p.id AND s.student_id = ?
                                   AND s.verdict = 'accepted') AS solved,
                           EXISTS (SELECT 1 FROM coding_submission s WHERE s.problem_id = p.id AND s.student_id = ?) AS tried
                    FROM coding_problem p WHERE p.status = 'published' ORDER BY p.title""", rs -> {
                List<String> topics = topics(rs.getArray("topics"));
                boolean solved = rs.getBoolean("solved");
                boolean tried = rs.getBoolean("tried");
                for (String topic : topics) {
                    int[] c = coding.computeIfAbsent(topic, k -> new int[3]);
                    c[2]++;
                    if (solved) {
                        c[0]++;
                    }
                    if (tried) {
                        c[1]++;
                    }
                }
                if (!solved) {
                    problems.add(new Problem(rs.getString("id"), rs.getString("title"), rs.getString("difficulty"),
                            topics));
                }
            }, student, student);
        }
        Map<String, CodingTopic> codingTopics = new LinkedHashMap<>();
        coding.forEach((k, v) -> codingTopics.put(k, new CodingTopic(v[0], v[1], v[2])));

        List<MockTest> tests = new ArrayList<>();
        if (features.isOn("assessments.mock_tests")) {
            jdbc.query("""
                    SELECT a.id, a.title, a.duration_minutes,
                           array_agg(DISTINCT q.topic) AS topics
                    FROM assessment a
                    JOIN assessment_question aq ON aq.assessment_id = a.id
                    JOIN question q ON q.id = aq.question_id
                    WHERE a.published AND a.ends_at > now()
                      AND (a.department_id IS NULL OR a.department_id = (SELECT department_id FROM student WHERE user_id = ?))
                      AND NOT EXISTS (SELECT 1 FROM attempt t WHERE t.assessment_id = a.id AND t.student_id = ?)
                    GROUP BY a.id ORDER BY a.title""", rs -> {
                tests.add(new MockTest(rs.getString("id"), rs.getString("title"), rs.getInt("duration_minutes"),
                        new HashSet<>(topics(rs.getArray("topics")))));
            }, student, student);
        }
        List<Fix> fixes = analysis.effective().suggestions().stream().filter(s -> "high".equals(s.priority()))
                .limit(2).map((AnalysisSuggestion s) -> new Fix(s.id(), s.message(), s.reason())).toList();
        return new Input(settings, gaps, held, applied, topicAccuracy(student), codingTopics, problems, tests, fixes,
                done);
    }

    private Map<String, Double> topicAccuracy(UUID student) {
        Map<String, Double> out = new LinkedHashMap<>();
        jdbc.query("""
                SELECT q.topic, sum(ans.awarded) AS got, sum(aq.marks) AS total
                FROM attempt t
                JOIN assessment_question aq ON aq.assessment_id = t.assessment_id
                JOIN question q ON q.id = aq.question_id
                JOIN answer ans ON ans.attempt_id = t.id AND ans.question_id = aq.question_id
                WHERE t.student_id = ? AND t.status <> 'in_progress' AND ans.awarded IS NOT NULL
                GROUP BY q.topic""", rs -> {
            double total = rs.getDouble("total");
            if (total > 0) {
                out.put(rs.getString("topic"), rs.getDouble("got") / total);
            }
        }, student);
        return out;
    }

    private static List<String> topics(Array array) throws SQLException {
        return array == null ? List.of() : Arrays.stream((Object[]) array.getArray()).map(String::valueOf).toList();
    }

    // ---- evidence --------------------------------------------------------------------------------

    /**
     * Marks tasks done when the student's own activity shows it: a problem solved, a test passed at 60% or
     * more, a skill that is in a newer analysis (applied, for a project), or a fix that a newer analysis no
     * longer suggests.
     */
    private void syncProgress(UUID student, PlanRow plan) {
        List<TaskRow> open = tasks(plan.id()).stream().filter(t -> t.status().equals("planned")).toList();
        if (open.isEmpty()) {
            return;
        }
        Set<String> solved = new HashSet<>(jdbc.queryForList("SELECT DISTINCT problem_id::text FROM coding_submission "
                + "WHERE student_id = ? AND verdict = 'accepted'", String.class, student));
        Set<String> passed = new HashSet<>(jdbc.queryForList("SELECT DISTINCT assessment_id::text FROM attempt "
                + "WHERE student_id = ? AND status <> 'in_progress' AND pending_count = 0 AND max_score > 0 "
                + "AND score / max_score >= 0.6", String.class, student));
        AnalysisDetail latest = analyses.latest(student).orElse(null);
        boolean newer = latest != null && !latest.id().equals(plan.analysisId());
        Set<String> held = new HashSet<>();
        Set<String> applied = new HashSet<>();
        Set<String> suggested = new HashSet<>();
        if (newer) {
            latest.effective().skills().forEach(s -> {
                if (s.strength() > 0) {
                    held.add(s.id());
                }
                if ("applied".equals(s.grade())) {
                    applied.add(s.id());
                }
            });
            latest.effective().suggestions().forEach(s -> suggested.add(s.id()));
        }
        Timestamp now = Timestamp.from(clock.instant());
        for (TaskRow t : open) {
            boolean met = switch (t.kind()) {
                case "practice" -> solved.contains(t.ref());
                case "mock_test" -> passed.contains(t.ref());
                case "learn" -> newer && held.contains(t.ref());
                case "project" -> newer && applied.contains(t.ref());
                case "resume_fix" -> newer && !suggested.contains(t.ref());
                default -> false;
            };
            if (met) {
                jdbc.update("UPDATE roadmap_task SET status = 'done', done_by = 'auto', done_at = ? WHERE id = ?", now,
                        t.id());
            }
        }
    }

    // ---- rows and views --------------------------------------------------------------------------

    private record TaskRow(UUID id, int week, int position, String kind, String ref, String title, String reason,
            String priority, double score, int minutes, String links, String status, String doneBy, Instant doneAt,
            Integer movedFrom) {}

    private Optional<PlanRow> plan(UUID student) {
        return jdbc.query("SELECT id, weekly_hours, target_date, starts_on, analysis_id, replanned_at, unscheduled, "
                + "notes::text AS notes, notes_at FROM roadmap_plan WHERE student_id = ?", (rs, i) -> new PlanRow(
                rs.getObject("id", UUID.class), rs.getInt("weekly_hours"),
                rs.getObject("target_date", LocalDate.class), rs.getObject("starts_on", LocalDate.class),
                rs.getObject("analysis_id", UUID.class), rs.getTimestamp("replanned_at").toInstant(),
                rs.getInt("unscheduled"), rs.getString("notes"),
                rs.getTimestamp("notes_at") == null ? null : rs.getTimestamp("notes_at").toInstant()), student)
                .stream().findFirst();
    }

    private List<TaskRow> tasks(UUID planId) {
        return jdbc.query("SELECT id, week_no, position, kind, ref, title, reason, priority, score, minutes, "
                + "links::text AS links, status, done_by, done_at, moved_from FROM roadmap_task WHERE plan_id = ? "
                + "ORDER BY week_no, position", (rs, i) -> new TaskRow(rs.getObject("id", UUID.class),
                rs.getInt("week_no"), rs.getInt("position"), rs.getString("kind"), rs.getString("ref"),
                rs.getString("title"), rs.getString("reason"), rs.getString("priority"), rs.getDouble("score"),
                rs.getInt("minutes"), rs.getString("links"), rs.getString("status"), rs.getString("done_by"),
                rs.getTimestamp("done_at") == null ? null : rs.getTimestamp("done_at").toInstant(),
                (Integer) rs.getObject("moved_from")), planId);
    }

    private RoadmapView build(UUID student, PlanRow plan, boolean withNotes) {
        List<TaskRow> rows = tasks(plan.id());
        int current = currentWeek(plan);
        int total = Math.max(Math.max(horizon(plan), current), rows.stream().mapToInt(TaskRow::week).max().orElse(0));
        Map<Integer, List<TaskRow>> byWeek = rows.stream().collect(Collectors.groupingBy(TaskRow::week));
        List<WeekView> weeks = new ArrayList<>();
        for (int w = 1; w <= total; w++) {
            List<TaskRow> inWeek = byWeek.getOrDefault(w, List.of());
            List<TaskView> views = inWeek.stream().map(this::view).toList();
            weeks.add(new WeekView(w, plan.startsOn().plusWeeks(w - 1), w == current,
                    inWeek.stream().mapToInt(TaskRow::minutes).sum(),
                    inWeek.stream().filter(t -> t.status().equals("done")).mapToInt(TaskRow::minutes).sum(),
                    inWeek.size(), (int) inWeek.stream().filter(t -> t.status().equals("done")).count(), views));
        }
        UUID latest = analyses.latest(student).map(AnalysisDetail::id).orElse(null);
        boolean outdated = latest != null && !latest.equals(plan.analysisId());
        Notes shown = plan.notes() == null ? null : notes.read(plan.notes(), plan.notesAt());
        return new RoadmapView(true, new RoadmapDtos.Settings(plan.weeklyHours(), plan.targetDate(), plan.startsOn(),
                current, total), weeks, (int) rows.stream().filter(t -> t.status().equals("done")).count(), rows.size(),
                plan.unscheduled(), outdated, shown, withNotes && notes.available(student),
                withNotes ? notes.left(student) : 0);
    }

    private TaskView view(TaskRow t) {
        List<TaskLink> links = json.readValue(t.links(), new TypeReference<List<TaskLink>>() {});
        return new TaskView(t.id(), t.kind(), t.ref(), t.title(), t.reason(), t.priority(), t.minutes(), links,
                t.status(), t.doneBy(), t.doneAt(), t.movedFrom());
    }

    private static String destination(TaskRow t) {
        return switch (t.kind()) {
            case "practice" -> "/s/practice/coding/" + t.ref();
            case "mock_test" -> "/s/assessments";
            case "resume_fix" -> "/s/resume";
            default -> "/s/roadmap";
        };
    }

    // ---- weeks -----------------------------------------------------------------------------------

    private LocalDate today() {
        return LocalDate.now(clock);
    }

    private static LocalDate weekStart(LocalDate d) {
        return d.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    private static LocalDate weekStart(LocalDate d, boolean ignored) {
        return weekStart(d);
    }

    int currentWeek(PlanRow plan) {
        return (int) (ChronoUnit.DAYS.between(plan.startsOn(), today()) / 7) + 1;
    }

    /** The last week of the plan: the week of the target date, or eight weeks when there is none. */
    private int horizon(PlanRow plan) {
        if (plan.targetDate() == null) {
            return DEFAULT_WEEKS;
        }
        long days = ChronoUnit.DAYS.between(plan.startsOn(), plan.targetDate());
        return (int) Math.max(2, Math.min(MAX_WEEKS, Math.ceil(days / 7.0)));
    }
}
