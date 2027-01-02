package com.placewise.api.coding;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.placewise.api.support.PistonStub;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

/** A student practising: the list, running and submitting, verdicts, limits and history. */
class CodingPracticeIntegrationTest extends CodingTestBase {

    private static final String BASE = "/api/v1/student/coding";

    private String submit(String token, String problem, String language, String source) throws Exception {
        return field(postBody(BASE + "/problems/" + problem + "/submit", token, code(language, source))
                .andExpect(status().isCreated()), "$.verdict");
    }

    @Test
    void aSwitchedOffFeatureIsUnreachable() throws Exception {
        String token = student("a@college.edu", "21CS001");
        jdbc.update("UPDATE feature_flag SET enabled = false WHERE key = 'coding.practice'");
        getAs(BASE + "/problems", token).andExpect(status().isNotFound());
        getAs(BASE + "/stats", token).andExpect(status().isNotFound());
    }

    @Test
    void onlyStudentsMayPractise() throws Exception {
        getAs(BASE + "/problems", faculty).andExpect(status().isForbidden());
        getAs(BASE + "/problems", admin).andExpect(status().isForbidden());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(BASE + "/problems"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void theListFiltersAndNeverShowsHiddenTests() throws Exception {
        String id = createProblem("Quokka addition");
        String token = student("a@college.edu", "21CS001");
        getAs(BASE + "/problems?search=quokka", token).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1)).andExpect(jsonPath("$.items[0].id").value(id))
                .andExpect(jsonPath("$.items[0].solved").value(false)).andExpect(jsonPath("$.streakDays").value(0));
        getAs(BASE + "/problems?difficulty=hard&search=quokka", token).andExpect(jsonPath("$.items.length()").value(0));
        getAs(BASE + "/problems?topic=arrays&search=quokka", token).andExpect(jsonPath("$.items.length()").value(1));
        getAs(BASE + "/problems?solved=solved&search=quokka", token).andExpect(jsonPath("$.items.length()").value(0));

        ResultActions detail = getAs(BASE + "/problems/" + id, token).andExpect(status().isOk())
                .andExpect(jsonPath("$.sampleTests.length()").value(2))
                .andExpect(jsonPath("$.constraints[0]").value("-1000 <= a, b <= 1000"))
                .andExpect(jsonPath("$.starterCode.python").exists())
                .andExpect(jsonPath("$.similarUrl").value("https://example.org/practice/add"));
        String raw = detail.andReturn().getResponse().getContentAsString();
        assertThat(raw).doesNotContain("10 20").doesNotContain("5945").doesNotContain("hidden");
    }

    @Test
    void aDraftProblemIsNotVisibleToStudents() throws Exception {
        String draft = field(postBody("/api/v1/coding/manage/problems", faculty, problem("Secret draft", "draft"))
                .andExpect(status().isCreated()), "$.id");
        String token = student("a@college.edu", "21CS001");
        getAs(BASE + "/problems/" + draft, token).andExpect(status().isNotFound());
        getAs(BASE + "/problems?search=secret", token).andExpect(jsonPath("$.items.length()").value(0));
    }

    @Test
    void runningChecksOnlyTheSamplesShowsThemAndSavesNothing() throws Exception {
        String id = createProblem("Add two numbers");
        String token = student("a@college.edu", "21CS001");
        postBody(BASE + "/problems/" + id + "/run", token, code("python", "# PROGRAM:SUM")).andExpect(status().isOk())
                .andExpect(jsonPath("$.verdict").value("accepted")).andExpect(jsonPath("$.passed").value(2))
                .andExpect(jsonPath("$.total").value(2)).andExpect(jsonPath("$.results[0].label").value("Sample 1"))
                .andExpect(jsonPath("$.results[0].expectedOutput").value("3\n"))
                .andExpect(jsonPath("$.results[0].actualOutput").value("3\n"));
        assertThat(PistonStub.SHARED.executions()).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM coding_submission", Integer.class)).isZero();
    }

    @Test
    void submittingRunsEveryTestSavesItAndNeverRevealsAHiddenOne() throws Exception {
        String id = createProblem("Add two numbers");
        String token = student("a@college.edu", "21CS001");
        ResultActions result = postBody(BASE + "/problems/" + id + "/submit", token, code("java", "// PROGRAM:SUM"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.verdict").value("accepted"))
                .andExpect(jsonPath("$.passed").value(5)).andExpect(jsonPath("$.total").value(5))
                .andExpect(jsonPath("$.results[2].label").value("Hidden 1"))
                .andExpect(jsonPath("$.results[2].verdict").value("accepted"));
        String raw = result.andReturn().getResponse().getContentAsString();
        assertThat(raw).doesNotContain("10 20").doesNotContain("5945").doesNotContain("input")
                .doesNotContain("expected");
        assertThat(PistonStub.SHARED.executions()).isEqualTo(5);
        // every program the student's submission ran was Java (the rest are the runner's readiness probes)
        assertThat(PistonStub.SHARED.languages().stream().filter("java"::equals).count()).isGreaterThanOrEqualTo(5);

        getAs(BASE + "/problems/" + id, token).andExpect(jsonPath("$.solved").value(true))
                .andExpect(jsonPath("$.timeLimitsMs.java").value(4000))
                .andExpect(jsonPath("$.timeLimitsMs.python").value(3000))
                .andExpect(jsonPath("$.timeLimitsMs.cpp").value(2000));
        getAs(BASE + "/problems", token).andExpect(jsonPath("$.solved").value(1))
                .andExpect(jsonPath("$.streakDays").value(1));
    }

    @Test
    void everyVerdictIsReported() throws Exception {
        String id = createProblem("Add two numbers");
        String token = student("a@college.edu", "21CS001");
        assertThat(submit(token, id, "python", "# PROGRAM:WRONG")).isEqualTo("wrong_answer");
        assertThat(submit(token, id, "cpp", "// PROGRAM:LOOP")).isEqualTo("time_limit");
        assertThat(submit(token, id, "javascript", "// PROGRAM:CRASH")).isEqualTo("runtime_error");
        assertThat(submit(token, id, "cpp", "// PROGRAM:NOCOMPILE")).isEqualTo("compile_error");
        // trailing spaces and blank lines at the end do not matter
        assertThat(submit(token, id, "python", "# PROGRAM:SUM_PADDED")).isEqualTo("accepted");
    }

    @Test
    void aCompileErrorStopsAfterOneRun() throws Exception {
        String id = createProblem("Add two numbers");
        String token = student("a@college.edu", "21CS001");
        postBody(BASE + "/problems/" + id + "/submit", token, code("cpp", "// PROGRAM:NOCOMPILE"))
                .andExpect(jsonPath("$.verdict").value("compile_error")).andExpect(jsonPath("$.passed").value(0))
                .andExpect(jsonPath("$.runtimeMs").doesNotExist());
        assertThat(PistonStub.SHARED.executions()).isEqualTo(1);
    }

    @Test
    void historyAndSavedCodeBelongToTheStudentWhoSubmittedThem() throws Exception {
        String id = createProblem("Add two numbers");
        String token = student("a@college.edu", "21CS001");
        String other = student("b@college.edu", "21CS002");
        String submission = field(postBody(BASE + "/problems/" + id + "/submit", token, code("python", "# PROGRAM:SUM"))
                .andExpect(status().isCreated()), "$.id");

        getAs(BASE + "/problems/" + id + "/submissions", token).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].verdict").value("accepted")).andExpect(jsonPath("$[0].code").doesNotExist());
        getAs(BASE + "/submissions/" + submission, token).andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("# PROGRAM:SUM")).andExpect(jsonPath("$.results.length()").value(5));
        getAs(BASE + "/problems/" + id + "/submissions", other).andExpect(jsonPath("$.length()").value(0));
        getAs(BASE + "/submissions/" + submission, other).andExpect(status().isNotFound());
    }

    @Test
    void statsCountSolvedProblemsByDifficultyAndTopic() throws Exception {
        String id = createProblem("Add two numbers");
        String token = student("a@college.edu", "21CS001");
        getAs(BASE + "/stats", token).andExpect(jsonPath("$.byDifficulty.easy.solved").value(0));
        submit(token, id, "python", "# PROGRAM:WRONG");
        getAs(BASE + "/stats", token).andExpect(jsonPath("$.byDifficulty.easy.solved").value(0));
        submit(token, id, "python", "# PROGRAM:SUM");
        getAs(BASE + "/stats", token).andExpect(jsonPath("$.byDifficulty.easy.solved").value(1))
                .andExpect(jsonPath("$.solved").value(1)).andExpect(jsonPath("$.streakDays").value(1))
                .andExpect(jsonPath("$.byTopic[?(@.topic == 'arrays')].solved").value(1));
    }

    @Test
    void anUnknownLanguageOrEmptyCodeIsRejectedBeforeAnythingRuns() throws Exception {
        String id = createProblem("Add two numbers");
        String token = student("a@college.edu", "21CS001");
        postBody(BASE + "/problems/" + id + "/run", token, code("cobol", "x")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.language").exists());
        postBody(BASE + "/problems/" + id + "/run", token, Map.of("language", "python", "code", " "))
                .andExpect(status().isBadRequest());
        assertThat(PistonStub.SHARED.executions()).isZero();
    }

    @Test
    void tenRunsAMinuteAreAllowedAndTheEleventhIsRefused() throws Exception {
        String id = createProblem("Add two numbers");
        String token = student("a@college.edu", "21CS001");
        for (int i = 0; i < 10; i++) {
            postBody(BASE + "/problems/" + id + "/run", token, code("python", "# PROGRAM:SUM")).andExpect(status().isOk());
        }
        postBody(BASE + "/problems/" + id + "/run", token, code("python", "# PROGRAM:SUM"))
                .andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
        postBody(BASE + "/problems/" + id + "/submit", token, code("python", "# PROGRAM:SUM"))
                .andExpect(status().isTooManyRequests());
        // another student is not affected
        String other = student("b@college.edu", "21CS002");
        postBody(BASE + "/problems/" + id + "/run", other, code("python", "# PROGRAM:SUM")).andExpect(status().isOk());
    }

    @Test
    void whenTheRunnerIsDownTheAnswerIsUnavailableWithARetryHintAndNothingIsSaved() throws Exception {
        String id = createProblem("Add two numbers");
        String token = student("a@college.edu", "21CS001");
        // the runner was working, then stopped
        postBody(BASE + "/problems/" + id + "/run", token, code("python", "# PROGRAM:SUM")).andExpect(status().isOk());
        PistonStub.SHARED.mode(PistonStub.Mode.DOWN);
        postBody(BASE + "/problems/" + id + "/submit", token, code("python", "# PROGRAM:SUM"))
                .andExpect(status().isServiceUnavailable()).andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.code").value("execution_unavailable"));
        postBody(BASE + "/problems/" + id + "/run", token, code("python", "# PROGRAM:SUM"))
                .andExpect(status().isServiceUnavailable());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM coding_submission", Integer.class)).isZero();
    }

    private static org.springframework.test.web.servlet.result.HeaderResultMatchers header() {
        return org.springframework.test.web.servlet.result.MockMvcResultMatchers.header();
    }
}
