package com.placewise.api.coding;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.placewise.api.support.PistonStub;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** The runner counts as ready only after a program has run in each of the four languages. */
class RunnerReadinessIntegrationTest extends CodingTestBase {

    private static final String BASE = "/api/v1/student/coding";

    private String problem() throws Exception {
        return createProblem("Add two numbers");
    }

    private Map<String, String> sum() {
        return Map.of("language", "python", "code", "# PROGRAM:SUM");
    }

    @Test
    void itBecomesReadyAfterAProgramRunsInEveryLanguageAndHealthSaysSo() throws Exception {
        mvc.perform(get("/api/v1/health")).andExpect(jsonPath("$.runner").value("warming_up"))
                .andExpect(jsonPath("$.status").value("ok"));
        String token = student("a@college.edu", "21CS001");
        postBody(BASE + "/problems/" + problem() + "/run", token, sum()).andExpect(status().isOk());
        assertThat(PistonStub.SHARED.languages()).contains("python", "java", "c++", "javascript");
        mvc.perform(get("/api/v1/health")).andExpect(jsonPath("$.runner").value("ready"));
    }

    @Test
    void whileItIsStartingRunAndSubmitSayTheRunnerIsStartingAndSaveNothing() throws Exception {
        String id = problem();
        String token = student("a@college.edu", "21CS001");
        PistonStub.SHARED.mode(PistonStub.Mode.DOWN);
        postBody(BASE + "/problems/" + id + "/submit", token, sum()).andExpect(status().isServiceUnavailable())
                .andExpect(header().exists("Retry-After")).andExpect(jsonPath("$.code").value("runner_starting"))
                .andExpect(jsonPath("$.detail").value("Runner is starting, try again in a moment."));
        mvc.perform(get("/api/v1/health")).andExpect(jsonPath("$.runner").value("warming_up"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM coding_submission", Integer.class)).isZero();
    }

    @Test
    void oneLanguageThatCannotRunKeepsTheRunnerNotReady() throws Exception {
        String id = problem();
        String token = student("a@college.edu", "21CS001");
        PistonStub.SHARED.breakLanguage("java");
        postBody(BASE + "/problems/" + id + "/run", token, sum()).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("runner_starting"));
        // Java loads a moment later: the next request finds everything ready
        PistonStub.SHARED.breakLanguage(null);
        Thread.sleep(2100); // the failed probe is shared for two seconds
        postBody(BASE + "/problems/" + id + "/run", token, sum()).andExpect(status().isOk());
    }

    @Test
    void afterBeingReadyAFailureIsUnavailableNotStarting() throws Exception {
        String id = problem();
        String token = student("a@college.edu", "21CS001");
        postBody(BASE + "/problems/" + id + "/run", token, sum()).andExpect(status().isOk());
        PistonStub.SHARED.mode(PistonStub.Mode.DOWN);
        postBody(BASE + "/problems/" + id + "/run", token, sum()).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("execution_unavailable"));
        mvc.perform(get("/api/v1/health")).andExpect(jsonPath("$.runner").value("unavailable"));
    }
}
