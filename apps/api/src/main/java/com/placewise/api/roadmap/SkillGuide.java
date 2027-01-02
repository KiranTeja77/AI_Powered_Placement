package com.placewise.api.roadmap;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * The curated guide behind the planner: hours, prerequisites and free links per skill, and which skills
 * the question bank's and the coding problems' topics point at. Read once at startup from
 * {@code roadmap/skill_guide.json}, which tools/roadmap/build_guide.py writes.
 */
@Component
public class SkillGuide {

    public record Link(String title, String url, String provider) {}

    public record Entry(int hours, List<String> prerequisites, List<Link> resources) {}

    private record Data(List<Link> fallbackResources, Map<String, List<String>> topicSkills,
            Map<String, List<String>> codingTopicSkills, Map<String, Entry> skills) {}

    private final Data data;

    @Autowired
    SkillGuide(JsonMapper json) throws IOException {
        try (InputStream in = new ClassPathResource("roadmap/skill_guide.json").getInputStream()) {
            this.data = json.readValue(in, Data.class);
        }
    }

    /** For tests: a guide made from parts. */
    SkillGuide(Map<String, Entry> skills, Map<String, List<String>> topicSkills,
            Map<String, List<String>> codingTopicSkills, List<Link> fallback) {
        this.data = new Data(fallback, topicSkills, codingTopicSkills, skills);
    }

    int hours(String skill) {
        Entry e = data.skills().get(skill);
        return e == null || e.hours() <= 0 ? 8 : e.hours();
    }

    List<String> prerequisites(String skill) {
        Entry e = data.skills().get(skill);
        return e == null || e.prerequisites() == null ? List.of() : e.prerequisites();
    }

    /** The skill's own links, or the two general sources when it has none. */
    List<Link> links(String skill) {
        Entry e = data.skills().get(skill);
        return e == null || e.resources() == null || e.resources().isEmpty() ? data.fallbackResources() : e.resources();
    }

    Map<String, List<String>> topicSkills() {
        return data.topicSkills();
    }

    Map<String, List<String>> codingTopicSkills() {
        return data.codingTopicSkills();
    }
}
