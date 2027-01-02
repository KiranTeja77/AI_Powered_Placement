package com.placewise.api.roadmap;

import java.util.List;
import java.util.Map;
import java.util.Set;

/** The planner's input and output. Plain data, so the planner needs neither a database nor a clock. */
final class PlanModel {

    private PlanModel() {}

    /** A skill a target role needs that the resume does not fully show. size: 1.0 missing, 0.5 only listed. */
    record Gap(String skillId, String name, String importance, double size, List<String> roles) {}

    record Problem(String id, String title, String difficulty, List<String> topics) {}

    record MockTest(String id, String title, int minutes, Set<String> topics) {}

    record Fix(String id, String message, String reason) {}

    /** How the student has done on coding problems in one topic. */
    record CodingTopic(int solved, int attempted, int total) {}

    record Settings(int weeklyHours, int firstWeek, int lastWeek, int usedInFirstWeek) {}

    record Input(
            Settings settings,
            List<Gap> gaps,
            /** Every skill the resume shows at all, listed or applied. */
            Set<String> held,
            /** Skills the resume shows applied. The planner never schedules one of these. */
            Set<String> applied,
            /** Question-bank topic to accuracy, 0 to 1, from the student's finished tests. */
            Map<String, Double> topicAccuracy,
            Map<String, CodingTopic> codingTopics,
            /** Published, unsolved practice problems. Empty when coding practice is off. */
            List<Problem> problems,
            /** Tests the student can still take. Empty when mock tests are off. */
            List<MockTest> tests,
            List<Fix> fixes,
            /** Tasks already done, by "kind:ref", so a re-plan does not schedule them again. */
            Map<String, Integer> done) {}

    record Link(String title, String url, boolean internal) {}

    record Task(int week, int position, String kind, String ref, String title, String reason, String priority,
            double score, int minutes, List<Link> links) {}

    record Plan(List<Task> tasks, int unscheduled) {}
}
