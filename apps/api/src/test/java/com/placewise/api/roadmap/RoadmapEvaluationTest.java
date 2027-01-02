package com.placewise.api.roadmap;

import static org.assertj.core.api.Assertions.assertThat;

import com.placewise.api.roadmap.PlanModel.Fix;
import com.placewise.api.roadmap.PlanModel.Gap;
import com.placewise.api.roadmap.PlanModel.Input;
import com.placewise.api.roadmap.PlanModel.Plan;
import com.placewise.api.roadmap.PlanModel.Settings;
import com.placewise.api.roadmap.PlanModel.Task;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Runs the planner on the analyses of the 18 development resumes (ml/dev, synthetic) at three weekly
 * budgets and checks the two rules that must always hold: no task for a skill the resume shows applied,
 * and no week planned beyond the hours given. It also measures how many core gaps get a task in the
 * first four weeks, and writes the table to target/roadmap-eval.md for docs/ml-report.md.
 *
 * <p>The profiles come from `uv run python -m ml.roadmap.export_profiles`. They have no test results,
 * coding practice or mock tests, because synthetic resumes have none: this measures the part of the plan
 * that comes from the resume, and says nothing about the weakness boost.
 */
class RoadmapEvaluationTest {

    private static final int[] HOURS = {4, 6, 10};
    private static final int WEEKS = 8;
    private static final int TOP_ROLES = 3;
    /** The plans written for the notes evaluation (ml/roadmap/evaluate_notes.py). */
    private static final int NOTES_HOURS = 6;

    private final JsonMapper json = JsonMapper.builder().build();

    private record Row(String resume, int coreGaps, int covered, int appliedTasks, int overBudgetWeeks,
            int unscheduled, int tasks, int earlySkillTasks, int earlyCoreTasks) {}

    private JsonNode profiles() throws IOException {
        try (InputStream in = getClass().getResourceAsStream("/roadmap/dev_profiles.json")) {
            assertThat(in).as("run ml.roadmap.export_profiles first").isNotNull();
            return json.readTree(in.readAllBytes());
        }
    }

    /** The same gap sizes the service uses: missing 1.0, partly shown or weakly matched 0.5. */
    private static double size(String status, double strength) {
        return switch (status) {
            case "missing" -> 1.0;
            case "partial" -> 0.5;
            case "matched" -> strength < 1.0 && strength > 0 ? 0.5 : 0.0;
            default -> 0.0;
        };
    }

    /** The plan of the last run, kept so the notes evaluation can read it. */
    private Plan lastPlan;

    private Row run(SkillGuide guide, JsonNode profile, int hours) {
        Set<String> held = new HashSet<>();
        Set<String> applied = new HashSet<>();
        for (JsonNode s : profile.get("skills")) {
            if (s.get("strength").asDouble() > 0) {
                held.add(s.get("id").asString());
            }
            if ("applied".equals(s.get("grade").asString())) {
                applied.add(s.get("id").asString());
            }
        }
        List<JsonNode> roles = new ArrayList<>();
        profile.get("roles").forEach(roles::add);
        roles.sort(Comparator.comparingDouble((JsonNode r) -> r.get("score").asDouble()).reversed());
        List<Gap> gaps = new ArrayList<>();
        for (JsonNode role : roles.subList(0, TOP_ROLES)) {
            for (JsonNode item : role.get("items")) {
                double size = size(item.get("status").asString(), item.get("strength").asDouble());
                if (size > 0) {
                    gaps.add(new Gap(item.get("skillId").asString(), item.get("name").asString(),
                            item.get("importance").asString(), size, List.of(role.get("name").asString())));
                }
            }
        }
        List<Fix> fixes = new ArrayList<>();
        for (JsonNode s : profile.get("suggestions")) {
            fixes.add(new Fix(s.get("id").asString(), s.get("message").asString(), s.get("reason").asString()));
        }
        Input in = new Input(new Settings(hours, 1, WEEKS, 0), gaps, held, applied, Map.of(), Map.of(), List.of(),
                List.of(), fixes, Map.of());
        Plan plan = new Planner(guide).plan(in);
        lastPlan = plan;

        Set<String> core = new HashSet<>();
        for (Gap g : gaps) {
            if (g.importance().equals("core") && !applied.contains(g.skillId())) {
                core.add(g.skillId());
            }
        }
        // A skill task serves a core gap when its skill is one, or a prerequisite of one (two levels deep).
        Set<String> serving = new HashSet<>(core);
        for (String c : core) {
            for (String p : guide.prerequisites(c)) {
                serving.add(p);
                serving.addAll(guide.prerequisites(p));
            }
        }
        Set<String> early = new HashSet<>();
        int earlySkillTasks = 0;
        int earlyCoreTasks = 0;
        int appliedTasks = 0;
        Map<Integer, Integer> perWeek = new HashMap<>();
        for (Task t : plan.tasks()) {
            perWeek.merge(t.week(), t.minutes(), Integer::sum);
            boolean skillTask = t.kind().equals("learn") || t.kind().equals("project");
            if (skillTask && applied.contains(t.ref())) {
                appliedTasks++;
            }
            if (skillTask && t.week() <= 4) {
                early.add(t.ref());
                earlySkillTasks++;
                if (serving.contains(t.ref())) {
                    earlyCoreTasks++;
                }
            }
        }
        int covered = (int) core.stream().filter(early::contains).count();
        int over = (int) perWeek.values().stream().filter(m -> m > hours * 60).count();
        return new Row(profile.get("resume").asString(), core.size(), covered, appliedTasks, over,
                plan.unscheduled(), plan.tasks().size(), earlySkillTasks, earlyCoreTasks);
    }

    @Test
    void thePlanKeepsItsTwoInvariantsOnEveryDevelopmentProfileAndCoversCoreGapsEarly() throws IOException {
        SkillGuide guide = new SkillGuide(json);
        JsonNode data = profiles();
        List<Map<String, Object>> plans = new ArrayList<>();
        StringBuilder out = new StringBuilder("| Weekly hours | Profiles | Core gaps | Covered in weeks 1 to 4 | Tasks for applied skills "
                + "| Weeks over budget | Skill tasks in weeks 1 to 4 that serve a core gap | Unscheduled tasks | Mean tasks per plan |\n|---|---|---|---|---|---|---|---|---|\n");
        for (int hours : HOURS) {
            int profiles = 0, core = 0, covered = 0, applied = 0, over = 0, unscheduled = 0, tasks = 0, early = 0, earlyCore = 0;
            for (JsonNode profile : data.get("profiles")) {
                Row r = run(guide, profile, hours);
                if (hours == NOTES_HOURS) {
                    List<Map<String, Object>> planTasks = new ArrayList<>();
                    int n = 0;
                    for (Task t : lastPlan.tasks()) {
                        boolean skill = t.kind().equals("learn") || t.kind().equals("project");
                        Map<String, Object> task = new HashMap<>();
                        task.put("id", "t" + (++n));
                        task.put("week", t.week());
                        task.put("kind", t.kind());
                        task.put("title", t.title());
                        task.put("skill_id", skill ? t.ref() : null);
                        planTasks.add(task);
                    }
                    plans.add(Map.of("resume", r.resume(), "weekly_hours", hours, "tasks", planTasks));
                }
                profiles++;
                core += r.coreGaps();
                covered += r.covered();
                applied += r.appliedTasks();
                over += r.overBudgetWeeks();
                unscheduled += r.unscheduled();
                tasks += r.tasks();
                early += r.earlySkillTasks();
                earlyCore += r.earlyCoreTasks();
                assertThat(r.appliedTasks()).as("%s at %d h: a task for an applied skill", r.resume(), hours).isZero();
                assertThat(r.overBudgetWeeks()).as("%s at %d h: a week over budget", r.resume(), hours).isZero();
            }
            out.append(String.format(Locale.ROOT, "| %d | %d | %d | %d (%.1f%%) | %d | %d | %d of %d (%.1f%%) | %d | %.1f |%n", hours, profiles,
                    core, covered, core == 0 ? 0.0 : 100.0 * covered / core, applied, over, earlyCore, early,
                    early == 0 ? 0.0 : 100.0 * earlyCore / early, unscheduled,
                    (double) tasks / profiles));
            assertThat(core).isPositive();
        }
        Files.writeString(Path.of("target", "roadmap-plans.json"), json.writeValueAsString(plans),
                StandardCharsets.UTF_8);
        Path target = Path.of("target", "roadmap-eval.md");
        Files.createDirectories(target.getParent());
        Files.writeString(target, out.toString(), StandardCharsets.UTF_8);
        System.out.println(out);
    }
}
