package com.placewise.api.roadmap;

import com.placewise.api.roadmap.PlanModel.CodingTopic;
import com.placewise.api.roadmap.PlanModel.Fix;
import com.placewise.api.roadmap.PlanModel.Gap;
import com.placewise.api.roadmap.PlanModel.Input;
import com.placewise.api.roadmap.PlanModel.Link;
import com.placewise.api.roadmap.PlanModel.MockTest;
import com.placewise.api.roadmap.PlanModel.Plan;
import com.placewise.api.roadmap.PlanModel.Problem;
import com.placewise.api.roadmap.PlanModel.Task;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * The deterministic core of the roadmap. It turns skill gaps, weak test topics and unsolved coding
 * topics into a week-by-week list of tasks. No model is involved: the same input always gives the same
 * plan, and docs/roadmap.md states every rule.
 *
 * <p>Priority of a gap = importance weight (core 3, important 2, bonus 1) x gap size (missing 1.0, only
 * listed 0.5) x weakness (1.0, rising to 2.0 as accuracy in a related test topic falls below 60%).
 */
final class Planner {

    static final double PASS = 0.6;
    private static final int PART_HOURS_CAP = 5;
    private static final int PRACTICE_PER_SKILL = 2;
    private static final int WEAK_TOPICS = 3;
    private static final int PRACTICE_PER_TOPIC = 2;
    private static final int FIX_MINUTES = 30;

    private final SkillGuide guide;

    Planner(SkillGuide guide) {
        this.guide = guide;
    }

    /** One thing to do, before it is given a week. */
    private record Draft(String kind, String ref, String title, String reason, double score, int minutes,
            List<Link> links) {}

    /** A skill that will get tasks: a learn entry (missing) or a project entry (only listed). */
    private record Entry(String skillId, String name, String importance, double score, boolean project,
            String reason, Set<String> prerequisiteOf) {}

    Plan plan(Input in) {
        int capacity = in.settings().weeklyHours() * 60;
        Map<String, Entry> entries = entries(in);
        List<Draft> ordered = order(in, entries, capacity);
        return place(in, ordered, capacity);
    }

    // ---- priorities ------------------------------------------------------------------------------

    static int weight(String importance) {
        return switch (importance) {
            case "core" -> 3;
            case "important" -> 2;
            default -> 1;
        };
    }

    static String label(double score) {
        return score >= 3.0 ? "high" : score >= 1.5 ? "medium" : "low";
    }

    /** 1.0 when nothing related is weak; up to 2.0 when related test accuracy is zero. */
    double weakness(Input in, String skill) {
        double worst = 1.0;
        for (Map.Entry<String, List<String>> topic : guide.topicSkills().entrySet()) {
            Double accuracy = in.topicAccuracy().get(topic.getKey());
            if (accuracy != null && accuracy < PASS && topic.getValue().contains(skill)) {
                worst = Math.max(worst, 1.0 + (PASS - accuracy) / PASS);
            }
        }
        for (Map.Entry<String, List<String>> topic : guide.codingTopicSkills().entrySet()) {
            CodingTopic c = in.codingTopics().get(topic.getKey());
            if (c != null && weakCoding(c) && topic.getValue().contains(skill)) {
                worst = Math.max(worst, 1.5);
            }
        }
        return worst;
    }

    private static boolean weakCoding(CodingTopic c) {
        return c.solved() == 0 || (c.attempted() > 0 && (double) c.solved() / c.attempted() < PASS);
    }

    private static double round(double v) {
        return Math.round(v * 100.0) / 100.0;
    }

    // ---- which skills get tasks ------------------------------------------------------------------

    private Map<String, Entry> entries(Input in) {
        // One entry per skill: the strongest claim any target role makes on it.
        Map<String, Gap> best = new LinkedHashMap<>();
        Map<String, List<String>> roles = new HashMap<>();
        for (Gap g : in.gaps()) {
            if (in.applied().contains(g.skillId())) {
                continue; // never schedule a skill the resume already shows applied
            }
            roles.computeIfAbsent(g.skillId(), k -> new ArrayList<>()).addAll(g.roles());
            Gap current = best.get(g.skillId());
            if (current == null || weight(g.importance()) * g.size() > weight(current.importance()) * current.size()) {
                best.put(g.skillId(), g);
            }
        }
        Map<String, Entry> out = new LinkedHashMap<>();
        for (Gap g : best.values()) {
            boolean project = g.size() < 1.0;
            double score = round(weight(g.importance()) * g.size() * weakness(in, g.skillId()));
            String reason = gapReason(in, g, roles.get(g.skillId()), project);
            out.put(g.skillId(), new Entry(g.skillId(), g.name(), g.importance(), score, project, reason, new HashSet<>()));
        }
        // Prerequisites the resume does not show at all go before the skills that need them.
        for (Entry e : new ArrayList<>(out.values())) {
            if (!e.project()) {
                addPrerequisites(in, out, e, e, 0);
            }
        }
        return out;
    }

    private void addPrerequisites(Input in, Map<String, Entry> out, Entry root, Entry from, int depth) {
        if (depth >= 2) {
            return;
        }
        for (String p : guide.prerequisites(from.skillId())) {
            if (in.held().contains(p) || in.applied().contains(p)) {
                continue;
            }
            Entry existing = out.get(p);
            if (existing == null) {
                existing = new Entry(p, skillName(in, p), root.importance(), round(root.score() - 0.01), false,
                        "", new HashSet<>());
                out.put(p, existing);
            }
            existing.prerequisiteOf().add(from.skillId());
            addPrerequisites(in, out, root, existing, depth + 1);
        }
    }

    private String skillName(Input in, String id) {
        for (Gap g : in.gaps()) {
            if (g.skillId().equals(id)) {
                return g.name();
            }
        }
        return humanize(id);
    }

    static String humanize(String id) {
        String spaced = id.replace('-', ' ');
        return spaced.substring(0, 1).toUpperCase(Locale.ROOT) + spaced.substring(1);
    }

    private String gapReason(Input in, Gap g, List<String> roles, boolean project) {
        String forRoles = roleList(roles);
        String base;
        if (project) {
            base = g.name() + " is only listed on your resume, so it counts half for " + forRoles
                    + ". A small project that uses it shows it applied.";
        } else {
            base = g.name() + " is " + (g.importance().equals("important") ? "an important" : "a " + g.importance())
                    + " skill for " + forRoles + " and is missing from your resume.";
        }
        String weak = weakNote(in, g.skillId());
        return weak.isEmpty() ? base : base + " " + weak;
    }

    private String weakNote(Input in, String skill) {
        for (Map.Entry<String, List<String>> topic : guide.topicSkills().entrySet()) {
            Double accuracy = in.topicAccuracy().get(topic.getKey());
            if (accuracy != null && accuracy < PASS && topic.getValue().contains(skill)) {
                return "Your " + topic.getKey() + " test accuracy is " + Math.round(accuracy * 100) + "%.";
            }
        }
        for (Map.Entry<String, List<String>> topic : guide.codingTopicSkills().entrySet()) {
            CodingTopic c = in.codingTopics().get(topic.getKey());
            if (c != null && weakCoding(c) && topic.getValue().contains(skill)) {
                return "You have solved " + c.solved() + " of " + c.total() + " " + topic.getKey()
                        + " practice problems.";
            }
        }
        return "";
    }

    private static String roleList(List<String> roles) {
        List<String> distinct = roles.stream().distinct().toList();
        if (distinct.isEmpty()) {
            return "your target roles";
        }
        if (distinct.size() == 1) {
            return distinct.get(0);
        }
        if (distinct.size() == 2) {
            return distinct.get(0) + " and " + distinct.get(1);
        }
        return distinct.get(0) + ", " + distinct.get(1) + " and " + (distinct.size() - 2) + " more";
    }

    // ---- the order -------------------------------------------------------------------------------

    private List<Draft> order(Input in, Map<String, Entry> entries, int capacity) {
        List<Entry> sorted = new ArrayList<>(entries.values());
        sorted.sort(Comparator.comparingDouble(Entry::score).reversed()
                .thenComparing(Comparator.comparingInt((Entry e) -> weight(e.importance())).reversed())
                .thenComparing(Entry::name));

        // Things that are not skills compete on the same scale, by score.
        List<Object> queue = new ArrayList<>(sorted);
        for (Fix f : in.fixes()) {
            queue.add(f);
        }
        queue.addAll(weakTopicGroups(in, entries));
        queue.sort(Comparator.comparingDouble((Object o) -> scoreOf(o)).reversed());

        List<Draft> drafts = new ArrayList<>();
        Set<String> emitted = new HashSet<>();
        Map<String, Integer> skipped = new HashMap<>(in.done());
        Set<String> problemsUsed = new HashSet<>();
        for (Object item : queue) {
            if (item instanceof Entry e) {
                emit(in, entries, e, emitted, new HashSet<>(), drafts, skipped, problemsUsed, capacity);
            } else if (item instanceof Fix f) {
                add(drafts, skipped, new Draft("resume_fix", f.id(), "Fix: " + f.message(), f.reason(), 2.5,
                        FIX_MINUTES, List.of(new Link("Resume analyzer", "/s/resume", true))));
            } else if (item instanceof TopicGroup g) {
                for (Problem p : g.problems()) {
                    if (problemsUsed.add(p.id())) {
                        add(drafts, skipped, practice(p, g.score(), g.reason()));
                    }
                }
            }
        }
        return drafts;
    }

    private static double scoreOf(Object o) {
        return o instanceof Entry e ? e.score() : o instanceof TopicGroup g ? g.score() : 2.5;
    }

    private void emit(Input in, Map<String, Entry> entries, Entry e, Set<String> emitted, Set<String> visiting,
            List<Draft> drafts, Map<String, Integer> skipped, Set<String> problemsUsed, int capacity) {
        if (emitted.contains(e.skillId()) || !visiting.add(e.skillId())) {
            return;
        }
        for (String p : guide.prerequisites(e.skillId())) {
            Entry pre = entries.get(p);
            if (pre != null) {
                emit(in, entries, pre, emitted, visiting, drafts, skipped, problemsUsed, capacity);
            }
        }
        emitted.add(e.skillId());
        String reason = e.reason().isEmpty() ? prerequisiteReason(entries, e) : e.reason();
        List<Link> links = guide.links(e.skillId()).stream().map(l -> new Link(l.title(), l.url(), false)).toList();
        if (e.project()) {
            int minutes = Math.min(6 * 60, capacity);
            add(drafts, skipped, new Draft("project", e.skillId(), "Build a small project that uses " + e.name(),
                    reason, e.score(), minutes, links));
        } else {
            int hours = guide.hours(e.skillId());
            int parts = Math.max(1, (int) Math.ceil(hours / (double) Math.min(PART_HOURS_CAP, capacity / 60)));
            int each = Math.max(30, (int) Math.round(hours * 60.0 / parts / 15.0) * 15);
            each = Math.min(each, capacity);
            for (int i = 1; i <= parts; i++) {
                String title = "Learn " + e.name() + (parts > 1 ? " (part " + i + " of " + parts + ")" : "");
                add(drafts, skipped, new Draft("learn", e.skillId(), title, reason, e.score(), each, links));
            }
        }
        // Practice problems that go with the skill come right after it.
        int taken = 0;
        for (Problem p : in.problems()) {
            if (taken >= PRACTICE_PER_SKILL) {
                break;
            }
            if (!problemsUsed.contains(p.id()) && problemSkills(p).contains(e.skillId())) {
                problemsUsed.add(p.id());
                taken++;
                add(drafts, skipped, practice(p, e.score(), "Practice for " + e.name() + ". Solving problems is how "
                        + "the skill sticks."));
            }
        }
    }

    private String prerequisiteReason(Map<String, Entry> entries, Entry e) {
        List<String> needs = e.prerequisiteOf().stream().map(id -> entries.get(id)).filter(x -> x != null)
                .map(Entry::name).sorted().toList();
        return e.name() + " comes first because " + (needs.isEmpty() ? "later skills need it"
                : String.join(" and ", needs) + (needs.size() > 1 ? " need" : " needs") + " it")
                + ", and it is not on your resume.";
    }

    private Set<String> problemSkills(Problem p) {
        Set<String> skills = new HashSet<>();
        for (String topic : p.topics()) {
            skills.addAll(guide.codingTopicSkills().getOrDefault(topic, List.of()));
        }
        return skills;
    }

    private Draft practice(Problem p, double score, String reason) {
        int minutes = switch (p.difficulty()) {
            case "easy" -> 30;
            case "medium" -> 45;
            default -> 60;
        };
        return new Draft("practice", p.id(), "Solve: " + p.title(), reason, score, minutes,
                List.of(new Link(p.title(), "/s/practice/coding/" + p.id(), true)));
    }

    private record TopicGroup(String topic, double score, String reason, List<Problem> problems) {}

    /** Weak coding topics with no skill gap of their own still get a little practice. */
    private List<TopicGroup> weakTopicGroups(Input in, Map<String, Entry> entries) {
        List<TopicGroup> groups = new ArrayList<>();
        List<Map.Entry<String, CodingTopic>> weak = in.codingTopics().entrySet().stream()
                .filter(t -> weakCoding(t.getValue()) && t.getValue().solved() < t.getValue().total())
                .sorted(Comparator.comparingInt((Map.Entry<String, CodingTopic> t) -> t.getValue().solved())
                        .thenComparing(Map.Entry::getKey))
                .limit(WEAK_TOPICS).toList();
        for (Map.Entry<String, CodingTopic> t : weak) {
            boolean covered = guide.codingTopicSkills().getOrDefault(t.getKey(), List.of()).stream()
                    .anyMatch(entries::containsKey);
            if (covered) {
                continue; // the skill's own tasks already bring practice
            }
            List<Problem> problems = in.problems().stream().filter(p -> p.topics().contains(t.getKey()))
                    .sorted(Comparator.comparingInt((Problem p) -> difficultyRank(p.difficulty())).thenComparing(Problem::title))
                    .limit(PRACTICE_PER_TOPIC).toList();
            if (!problems.isEmpty()) {
                CodingTopic c = t.getValue();
                groups.add(new TopicGroup(t.getKey(), round(1.5), "You have solved " + c.solved() + " of " + c.total()
                        + " " + t.getKey() + " practice problems.", problems));
            }
        }
        return groups;
    }

    private static int difficultyRank(String d) {
        return "easy".equals(d) ? 0 : "medium".equals(d) ? 1 : 2;
    }

    /** Adds a draft unless the same task was already done, in which case the done count is used up. */
    private static void add(List<Draft> drafts, Map<String, Integer> skipped, Draft d) {
        String key = d.kind() + ":" + d.ref();
        int left = skipped.getOrDefault(key, 0);
        if (left > 0) {
            skipped.put(key, left - 1);
            return;
        }
        drafts.add(d);
    }

    // ---- the weeks -------------------------------------------------------------------------------

    private Plan place(Input in, List<Draft> drafts, int capacity) {
        int first = in.settings().firstWeek();
        int last = Math.max(first, in.settings().lastWeek());
        int[] room = new int[last + 2];
        for (int w = first; w <= last; w++) {
            room[w] = capacity;
        }
        room[first] = Math.max(0, capacity - in.settings().usedInFirstWeek());

        // Every second week keeps a slot for a test or a revision.
        Map<Integer, Integer> slot = new LinkedHashMap<>();
        List<MockTest> tests = new ArrayList<>(in.tests());
        Map<Integer, MockTest> testFor = new LinkedHashMap<>();
        for (int w = first; w <= last; w++) {
            if (w % 2 != 0) {
                continue;
            }
            int minutes = Math.min(room[w], Math.max(30, (int) Math.round(capacity * 0.25 / 15.0) * 15));
            MockTest test = pickTest(in, tests, Math.min(room[w], capacity / 2));
            if (test != null) {
                tests.remove(test);
                testFor.put(w, test);
                minutes = test.minutes();
            }
            if (minutes > 0 && minutes <= room[w]) {
                slot.put(w, minutes);
                room[w] -= minutes;
            }
        }

        List<Task> tasks = new ArrayList<>();
        int week = first;
        int unscheduled = 0;
        Map<Integer, Integer> count = new HashMap<>();
        for (Draft d : drafts) {
            while (week <= last && room[week] < d.minutes()) {
                week++;
            }
            if (week > last) {
                unscheduled++;
                continue;
            }
            room[week] -= d.minutes();
            int position = count.merge(week, 1, Integer::sum);
            tasks.add(new Task(week, position, d.kind(), d.ref(), d.title(), d.reason(), label(d.score()), d.score(),
                    d.minutes(), d.links()));
        }

        for (Map.Entry<Integer, Integer> s : slot.entrySet()) {
            int w = s.getKey();
            MockTest test = testFor.get(w);
            if (test != null) {
                tasks.add(new Task(w, 0, "mock_test", test.id(), "Take the mock test: " + test.title(),
                        testReason(in, test), "medium", 2.0, test.minutes(),
                        List.of(new Link("Mock tests", "/s/assessments", true))));
                continue;
            }
            List<String> covered = tasks.stream().filter(t -> t.week() < w && (t.kind().equals("learn")
                    || t.kind().equals("project") || t.kind().equals("practice"))).map(t -> t.title()
                    .replaceFirst("^(Learn |Build a small project that uses |Solve: )", "")
                    .replaceFirst(" \\(part \\d+ of \\d+\\)$", "")).distinct().limit(3).toList();
            if (!covered.isEmpty()) {
                tasks.add(new Task(w, 0, "revision", "revision-" + w, "Revise what you have covered so far",
                        "Go back over " + String.join(", ", covered)
                                + ". Revisiting it a week later is what makes it stay.", "medium", 2.0, s.getValue(),
                        List.of()));
            }
        }
        tasks.sort(Comparator.comparingInt(Task::week).thenComparingInt(Task::position));
        List<Task> numbered = new ArrayList<>();
        Map<Integer, Integer> next = new HashMap<>();
        for (Task t : tasks) {
            int p = next.merge(t.week(), 1, Integer::sum);
            numbered.add(new Task(t.week(), p, t.kind(), t.ref(), t.title(), t.reason(), t.priority(), t.score(),
                    t.minutes(), t.links()));
        }
        return new Plan(numbered, unscheduled);
    }

    /** A test that covers the student's weakest topic first, if it fits. */
    private MockTest pickTest(Input in, List<MockTest> tests, int maxMinutes) {
        return tests.stream().filter(t -> t.minutes() <= maxMinutes)
                .min(Comparator.comparingDouble((MockTest t) -> -weakTopicsIn(in, t)).thenComparing(MockTest::title))
                .orElse(null);
    }

    private double weakTopicsIn(Input in, MockTest t) {
        return t.topics().stream().filter(topic -> {
            Double a = in.topicAccuracy().get(topic);
            return a != null && a < PASS;
        }).count();
    }

    private String testReason(Input in, MockTest t) {
        List<String> weak = t.topics().stream().filter(topic -> {
            Double a = in.topicAccuracy().get(topic);
            return a != null && a < PASS;
        }).sorted().limit(2).toList();
        return weak.isEmpty() ? "A timed test shows what has stuck and what has not. Passing it needs 60%."
                : "It covers " + String.join(" and ", weak) + ", where your test accuracy is below 60%.";
    }
}
