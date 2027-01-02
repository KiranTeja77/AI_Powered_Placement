package com.placewise.api.roadmap;

import static org.assertj.core.api.Assertions.assertThat;

import com.placewise.api.roadmap.PlanModel.CodingTopic;
import com.placewise.api.roadmap.PlanModel.Fix;
import com.placewise.api.roadmap.PlanModel.Gap;
import com.placewise.api.roadmap.PlanModel.Input;
import com.placewise.api.roadmap.PlanModel.MockTest;
import com.placewise.api.roadmap.PlanModel.Plan;
import com.placewise.api.roadmap.PlanModel.Problem;
import com.placewise.api.roadmap.PlanModel.Settings;
import com.placewise.api.roadmap.PlanModel.Task;
import com.placewise.api.roadmap.SkillGuide.Entry;
import com.placewise.api.roadmap.SkillGuide.Link;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/** The planner's rules: priority, order, hours, revision slots and what it never schedules. */
class PlannerTest {

    private static final Link DOCS = new Link("Docs", "https://example.org/docs", "Official docs");

    private final SkillGuide guide = new SkillGuide(
            Map.of("docker", new Entry(8, List.of("linux"), List.of(DOCS)),
                    "linux", new Entry(10, List.of(), List.of()),
                    "kubernetes", new Entry(12, List.of("docker"), List.of()),
                    "sql", new Entry(15, List.of(), List.of()),
                    "git", new Entry(4, List.of(), List.of()),
                    "data-structures", new Entry(30, List.of(), List.of()),
                    "redis", new Entry(3, List.of(), List.of())),
            Map.of("Database management", List.of("sql")),
            Map.of("arrays", List.of("data-structures"), "graphs", List.of("data-structures")),
            List.of(new Link("General", "https://example.org/general", "General")));
    private final Planner planner = new Planner(guide);

    private static Gap gap(String id, String importance, double size) {
        return new Gap(id, Planner.humanize(id), importance, size, List.of("Backend Developer"));
    }

    private static Input input(int hours, int lastWeek, List<Gap> gaps) {
        return new Input(new Settings(hours, 1, lastWeek, 0), gaps, Set.of(), Set.of(), Map.of(), Map.of(), List.of(),
                List.of(), List.of(), Map.of());
    }

    private static Input with(Input in, Set<String> held, Set<String> applied, Map<String, Double> accuracy,
            Map<String, CodingTopic> coding, List<Problem> problems, List<MockTest> tests, List<Fix> fixes,
            Map<String, Integer> done) {
        return new Input(in.settings(), in.gaps(), held, applied, accuracy, coding, problems, tests, fixes, done);
    }

    private static List<Task> of(Plan plan, String kind) {
        return plan.tasks().stream().filter(t -> t.kind().equals(kind)).toList();
    }

    // ---- priority ---------------------------------------------------------------------------------

    @Test
    void priorityIsImportanceTimesGapSizeAndOnlyListedSkillsBecomeProjects() {
        Plan plan = planner.plan(input(10, 6, List.of(gap("git", "core", 1.0), gap("sql", "core", 0.5),
                gap("redis", "bonus", 1.0))));
        Task git = of(plan, "learn").stream().filter(t -> t.ref().equals("git")).findFirst().orElseThrow();
        Task sql = of(plan, "project").get(0);
        Task redis = of(plan, "learn").stream().filter(t -> t.ref().equals("redis")).findFirst().orElseThrow();
        assertThat(git.score()).isEqualTo(3.0);
        assertThat(git.priority()).isEqualTo("high");
        assertThat(sql.ref()).isEqualTo("sql");
        assertThat(sql.score()).isEqualTo(1.5);
        assertThat(sql.priority()).isEqualTo("medium");
        assertThat(redis.score()).isEqualTo(1.0);
        assertThat(redis.priority()).isEqualTo("low");
    }

    @Test
    void coreGapsComeBeforeImportantAndBonusOnes() {
        Plan plan = planner.plan(input(10, 6, List.of(gap("redis", "bonus", 1.0), gap("git", "core", 1.0),
                gap("sql", "important", 1.0))));
        List<String> order = plan.tasks().stream().filter(t -> t.kind().equals("learn")).map(Task::ref).distinct()
                .toList();
        assertThat(order).containsExactly("git", "sql", "redis");
    }

    @Test
    void weakAccuracyInARelatedTestTopicRaisesPriority() {
        Input base = input(10, 6, List.of(gap("sql", "important", 1.0)));
        double plain = planner.plan(base).tasks().get(0).score();
        Input weak = with(base, Set.of(), Set.of(), Map.of("Database management", 0.3), Map.of(), List.of(),
                List.of(), List.of(), Map.of());
        Plan plan = planner.plan(weak);
        // 0.3 accuracy is half way below 60%, so the weakness factor is 1.5: 2 x 1.0 x 1.5 = 3.0
        assertThat(plain).isEqualTo(2.0);
        assertThat(plan.tasks().get(0).score()).isEqualTo(3.0);
        assertThat(plan.tasks().get(0).priority()).isEqualTo("high");
        assertThat(plan.tasks().get(0).reason()).contains("Database management test accuracy is 30%");
    }

    @Test
    void accuracyAtOrAboveSixtyPercentChangesNothing() {
        Input base = input(10, 6, List.of(gap("sql", "important", 1.0)));
        Input fine = with(base, Set.of(), Set.of(), Map.of("Database management", 0.6), Map.of(), List.of(),
                List.of(), List.of(), Map.of());
        assertThat(planner.plan(fine).tasks().get(0).score()).isEqualTo(2.0);
    }

    @Test
    void theReasonNamesTheSkillTheRoleAndWhyItIsThere() {
        Plan plan = planner.plan(input(10, 6, List.of(gap("git", "core", 1.0))));
        assertThat(plan.tasks().get(0).reason())
                .isEqualTo("Git is a core skill for Backend Developer and is missing from your resume.");
    }

    // ---- never schedule what is already applied ---------------------------------------------------

    @Test
    void aSkillTheResumeShowsAppliedIsNeverScheduled() {
        Input base = input(10, 6, List.of(gap("git", "core", 1.0), gap("sql", "core", 0.5)));
        Input in = with(base, Set.of("git", "sql"), Set.of("git", "sql"), Map.of(), Map.of(), List.of(), List.of(),
                List.of(), Map.of());
        Plan plan = planner.plan(in);
        assertThat(plan.tasks().stream().map(Task::ref)).doesNotContain("git", "sql");
    }

    // ---- prerequisites ----------------------------------------------------------------------------

    @Test
    void aPrerequisiteTheResumeLacksIsAddedAndComesFirst() {
        Plan plan = planner.plan(input(20, 8, List.of(gap("kubernetes", "core", 1.0))));
        List<String> order = plan.tasks().stream().filter(t -> t.kind().equals("learn")).map(Task::ref).distinct()
                .toList();
        // kubernetes needs docker, which needs linux; neither is on the resume
        assertThat(order).containsExactly("linux", "docker", "kubernetes");
        Task linux = of(plan, "learn").stream().filter(t -> t.ref().equals("linux")).findFirst().orElseThrow();
        assertThat(linux.reason()).contains("comes first because Docker needs it");
    }

    @Test
    void aPrerequisiteTheResumeAlreadyHoldsIsNotScheduled() {
        Input base = input(20, 8, List.of(gap("kubernetes", "core", 1.0)));
        Input in = with(base, Set.of("docker", "linux"), Set.of(), Map.of(), Map.of(), List.of(), List.of(),
                List.of(), Map.of());
        assertThat(of(planner.plan(in), "learn").stream().map(Task::ref).distinct()).containsExactly("kubernetes");
    }

    @Test
    void everyTaskOfAPrerequisiteIsInAnEarlierOrTheSameWeekAsItsDependentsFirstTask() {
        Plan plan = planner.plan(input(6, 20, List.of(gap("kubernetes", "core", 1.0))));
        int lastLinux = of(plan, "learn").stream().filter(t -> t.ref().equals("linux")).mapToInt(Task::week).max().orElse(0);
        int firstKube = of(plan, "learn").stream().filter(t -> t.ref().equals("kubernetes")).mapToInt(Task::week)
                .min().orElse(0);
        assertThat(lastLinux).isLessThanOrEqualTo(firstKube);
    }

    // ---- hours ------------------------------------------------------------------------------------

    @Test
    void aWeekNeverHoldsMoreThanTheWeeklyHours() {
        for (int hours : new int[] {2, 3, 6, 10, 40}) {
            Plan plan = planner.plan(input(hours, 12, List.of(gap("kubernetes", "core", 1.0),
                    gap("data-structures", "core", 1.0), gap("sql", "important", 1.0), gap("git", "core", 0.5))));
            Map<Integer, Integer> minutes = plan.tasks().stream()
                    .collect(Collectors.groupingBy(Task::week, Collectors.summingInt(Task::minutes)));
            assertThat(minutes.values()).allSatisfy(m -> assertThat(m).isLessThanOrEqualTo(hours * 60));
        }
    }

    @Test
    void aBigSkillIsSplitIntoPartsThatEachFitTheWeek() {
        Plan plan = planner.plan(input(4, 20, List.of(gap("data-structures", "core", 1.0))));
        List<Task> parts = of(plan, "learn");
        assertThat(parts.size()).isGreaterThan(1);
        assertThat(parts.get(0).title()).startsWith("Learn Data structures (part 1 of ");
        assertThat(parts).allSatisfy(t -> assertThat(t.minutes()).isLessThanOrEqualTo(4 * 60));
        // the parts together are about the skill's hours
        assertThat(parts.stream().mapToInt(Task::minutes).sum()).isBetween(28 * 60, 32 * 60);
    }

    @Test
    void tasksThatDoNotFitBeforeTheTargetDateAreCountedNotDropped() {
        Plan plan = planner.plan(input(2, 2, List.of(gap("data-structures", "core", 1.0), gap("sql", "core", 1.0))));
        assertThat(plan.unscheduled()).isGreaterThan(0);
        assertThat(plan.tasks()).allSatisfy(t -> assertThat(t.week()).isBetween(1, 2));
    }

    @Test
    void theSameInputAlwaysGivesTheSamePlan() {
        Input in = input(6, 10, List.of(gap("kubernetes", "core", 1.0), gap("sql", "important", 0.5),
                gap("git", "core", 1.0)));
        assertThat(planner.plan(in)).isEqualTo(planner.plan(in));
    }

    // ---- revision and tests every second week -----------------------------------------------------

    @Test
    void everySecondWeekHasARevisionSlotOnceSomethingWasCovered() {
        Plan plan = planner.plan(input(6, 8, List.of(gap("data-structures", "core", 1.0), gap("sql", "core", 1.0))));
        List<Integer> weeks = of(plan, "revision").stream().map(Task::week).toList();
        assertThat(weeks).contains(2, 4, 6).doesNotContain(1, 3, 5);
        assertThat(of(plan, "revision").get(0).reason()).contains("Go back over");
    }

    @Test
    void aMockTestThatFitsTakesTheSlotAndOneThatDoesNotLeavesARevision() {
        MockTest short60 = new MockTest("t1", "Database basics", 60, Set.of("Database management"));
        MockTest long180 = new MockTest("t2", "Full length", 240, Set.of("Operating systems"));
        Input base = input(6, 4, List.of(gap("sql", "core", 1.0)));
        Input in = with(base, Set.of(), Set.of(), Map.of("Database management", 0.4), Map.of(), List.of(),
                List.of(long180, short60), List.of(), Map.of());
        Plan plan = planner.plan(in);
        assertThat(of(plan, "mock_test")).extracting(Task::ref).contains("t1").doesNotContain("t2");
        assertThat(of(plan, "mock_test").get(0).reason()).contains("Database management");
        // a 240-minute test is more than half of a 6-hour week, so it never takes a slot; no week goes over the cap
        plan.tasks().stream().collect(Collectors.groupingBy(Task::week, Collectors.summingInt(Task::minutes)))
                .values().forEach(m -> assertThat(m).isLessThanOrEqualTo(360));
    }

    // ---- practice ---------------------------------------------------------------------------------

    private static final List<Problem> PROBLEMS = List.of(
            new Problem("p-a1", "Two sum", "easy", List.of("arrays")),
            new Problem("p-a2", "Rotate list", "medium", List.of("arrays")),
            new Problem("p-a3", "Max subarray", "hard", List.of("arrays")),
            new Problem("p-g1", "Count islands", "medium", List.of("graphs")));

    @Test
    void practiceProblemsFollowTheSkillTheyBelongToAndAreCappedAtTwo() {
        Input base = input(10, 10, List.of(gap("data-structures", "core", 1.0)));
        Input in = with(base, Set.of(), Set.of(), Map.of(), Map.of(), PROBLEMS, List.of(), List.of(), Map.of());
        List<Task> practice = of(planner.plan(in), "practice");
        assertThat(practice).hasSize(2);
        assertThat(practice.get(0).reason()).contains("Practice for Data structures");
    }

    @Test
    void aWeakCodingTopicWithNoSkillGapStillGetsAFewProblems() {
        Input base = input(10, 10, List.of());
        Input in = with(base, Set.of("data-structures"), Set.of("data-structures"), Map.of(),
                Map.of("graphs", new CodingTopic(0, 0, 1)), PROBLEMS, List.of(), List.of(), Map.of());
        List<Task> practice = of(planner.plan(in), "practice");
        assertThat(practice).extracting(Task::ref).containsExactly("p-g1");
        assertThat(practice.get(0).reason()).isEqualTo("You have solved 0 of 1 graphs practice problems.");
    }

    // ---- fixes and what is already done -----------------------------------------------------------

    @Test
    void aResumeFixBecomesAShortTask() {
        Input base = input(10, 4, List.of());
        Input in = with(base, Set.of(), Set.of(), Map.of(), Map.of(), List.of(), List.of(),
                List.of(new Fix("s1", "Add measurable results to your bullets", "Numbers make impact concrete.")),
                Map.of());
        Task fix = of(planner.plan(in), "resume_fix").get(0);
        assertThat(fix.minutes()).isEqualTo(30);
        assertThat(fix.title()).isEqualTo("Fix: Add measurable results to your bullets");
    }

    @Test
    void tasksAlreadyDoneAreNotScheduledAgain() {
        Input base = input(10, 6, List.of(gap("git", "core", 1.0), gap("sql", "core", 1.0)));
        Input in = with(base, Set.of(), Set.of(), Map.of(), Map.of(), List.of(), List.of(), List.of(),
                Map.of("learn:git", 1));
        assertThat(planner.plan(in).tasks().stream().filter(t -> t.kind().equals("learn")).map(Task::ref))
                .doesNotContain("git");
    }

    @Test
    void aSkillWithDoneTasksOnlyHasItsRemainingPartsPlanned() {
        Input base = input(4, 20, List.of(gap("data-structures", "core", 1.0)));
        int all = of(planner.plan(base), "learn").size();
        Input in = with(base, Set.of(), Set.of(), Map.of(), Map.of(), List.of(), List.of(), List.of(),
                Map.of("learn:data-structures", 2));
        assertThat(of(planner.plan(in), "learn")).hasSize(all - 2);
    }

    @Test
    void theFirstWeekHasLessRoomWhenSomethingWasAlreadyDoneInIt() {
        Input base = input(6, 6, List.of(gap("git", "core", 1.0), gap("sql", "core", 1.0)));
        Input in = new Input(new Settings(6, 3, 8, 300), base.gaps(), Set.of(), Set.of(), Map.of(), Map.of(),
                List.of(), List.of(), List.of(), Map.of());
        Map<Integer, Integer> minutes = planner.plan(in).tasks().stream()
                .collect(Collectors.groupingBy(Task::week, Collectors.summingInt(Task::minutes)));
        // 60 minutes are left in week 3 and nothing fits there, so it waits for week 4
        assertThat(minutes.getOrDefault(3, 0)).isLessThanOrEqualTo(60);
    }

    @Test
    void everyLearnTaskCarriesLinksAndSkillsWithoutTheirOwnGetTheGeneralSources() {
        Plan plan = planner.plan(input(10, 6, List.of(gap("docker", "core", 1.0), gap("redis", "bonus", 1.0))));
        Task docker = of(plan, "learn").stream().filter(t -> t.ref().equals("docker")).findFirst().orElseThrow();
        Task redis = of(plan, "learn").stream().filter(t -> t.ref().equals("redis")).findFirst().orElseThrow();
        assertThat(docker.links()).extracting(PlanModel.Link::url).containsExactly("https://example.org/docs");
        assertThat(redis.links()).extracting(PlanModel.Link::url).containsExactly("https://example.org/general");
    }
}
