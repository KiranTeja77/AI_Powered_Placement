package com.placewise.api.coding;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** The starter problems that ship with the product: their counts, their tests, and what a student may see. */
class CodingSeedIntegrationTest extends CodingTestBase {

    private static final String BASE = "/api/v1/student/coding";

    @Test
    void fortyProblemsAreSeededWithTheAgreedMixOfDifficultyAndTopics() {
        Map<String, Object> counts = jdbc.queryForMap("""
                SELECT count(*) FILTER (WHERE difficulty = 'easy') AS easy,
                       count(*) FILTER (WHERE difficulty = 'medium') AS medium,
                       count(*) FILTER (WHERE difficulty = 'hard') AS hard,
                       count(*) AS total FROM coding_problem WHERE seed_key IS NOT NULL AND status = 'published'
                """);
        assertThat(counts).containsEntry("easy", 16L).containsEntry("medium", 18L).containsEntry("hard", 6L)
                .containsEntry("total", 40L);
        List<String> topics = jdbc.queryForList(
                "SELECT DISTINCT unnest(topics) FROM coding_problem WHERE seed_key IS NOT NULL", String.class);
        assertThat(topics).contains("arrays", "strings", "hashing", "two-pointers", "stack", "binary-search", "trees",
                "graphs", "dp", "greedy");
    }

    @Test
    void everySeededProblemHasSamplesHiddenTestsAndAValidLink() {
        List<Map<String, Object>> rows = jdbc.queryForList("""
                SELECT p.seed_key, p.similar_url,
                       count(*) FILTER (WHERE t.sample) AS samples, count(*) FILTER (WHERE NOT t.sample) AS hidden
                FROM coding_problem p JOIN coding_test t ON t.problem_id = p.id
                WHERE p.seed_key IS NOT NULL GROUP BY p.id
                """);
        assertThat(rows).hasSize(40);
        for (Map<String, Object> row : rows) {
            long samples = (Long) row.get("samples");
            long hidden = (Long) row.get("hidden");
            assertThat(samples).as("samples of %s", row.get("seed_key")).isBetween(2L, 3L);
            assertThat(hidden).as("hidden tests of %s", row.get("seed_key")).isBetween(8L, 15L);
            Object link = row.get("similar_url");
            if (link != null) {
                assertThat(link.toString()).startsWith("https://");
            }
        }
    }

    @Test
    void aStudentSeesTheSeededProblemsButNoneOfTheirHiddenTests() throws Exception {
        String token = student("a@college.edu", "21CS001");
        getAs(BASE + "/problems", token).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(40));
        String id = jdbc.queryForObject("SELECT id::text FROM coding_problem WHERE seed_key = 'sum-of-evens'",
                String.class);
        String hidden = jdbc.queryForObject("""
                SELECT input FROM coding_test WHERE problem_id = ?::uuid AND NOT sample ORDER BY position DESC LIMIT 1
                """, String.class, id);
        String raw = getAs(BASE + "/problems/" + id, token).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(raw).doesNotContain(hidden.strip());
        assertThat(raw).contains("sampleTests");
    }
}
