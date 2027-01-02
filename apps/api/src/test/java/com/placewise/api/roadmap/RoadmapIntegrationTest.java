package com.placewise.api.roadmap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.placewise.api.support.AiStub;
import com.placewise.api.support.IntegrationTestBase;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/** The roadmap against PostgreSQL, with the analyzer replaced by an HTTP stub. */
@TestPropertySource(properties = "app.llm.daily-limit=2")
class RoadmapIntegrationTest extends IntegrationTestBase {

    @Autowired JsonMapper mapper;

    @BeforeEach
    void flagsOn() {
        jdbc.update("UPDATE feature_flag SET enabled = true WHERE key IN "
                + "('learning.catalogue', 'learning.roadmap', 'learning.recommendations', 'learning.ai_plan')");
    }

    private String student(String email, String rollNo) throws Exception {
        register(email, rollNo);
        return accessTokenFor(email);
    }

    private static MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder request, String token) {
        return request.header("Authorization", "Bearer " + token);
    }

    private String analyze(String token) throws Exception {
        String body = mapper.writeValueAsString(Map.of("text", AiStub.sampleResume(),
                "targetRoles", List.of("backend-developer")));
        String json = mvc.perform(auth(post("/api/v1/resumes/analyze"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.id");
    }

    private ResultActions setup(String token, int hours, LocalDate target) throws Exception {
        String body = mapper.writeValueAsString(target == null ? Map.of("weeklyHours", hours)
                : Map.of("weeklyHours", hours, "targetDate", target.toString()));
        return mvc.perform(auth(put("/api/v1/student/roadmap"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions view(String token) throws Exception {
        return mvc.perform(auth(get("/api/v1/student/roadmap"), token));
    }

    private String plan(String token) throws Exception {
        return view(token).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    @Test
    void aDisabledFeatureIsNotFound() throws Exception {
        String token = student("rm0@college.edu", "21CS950");
        jdbc.update("UPDATE feature_flag SET enabled = false WHERE key = 'learning.roadmap'");
        view(token).andExpect(status().isNotFound());
        mvc.perform(auth(get("/api/v1/student/roadmap/recommendations"), token)).andExpect(status().isNotFound());
        mvc.perform(auth(post("/api/v1/student/roadmap/notes"), token)).andExpect(status().isNotFound());
    }

    @Test
    void turningRecommendationsOffHidesOnlyRecommendations() throws Exception {
        String token = student("rm1@college.edu", "21CS951");
        jdbc.update("UPDATE feature_flag SET enabled = false WHERE key = 'learning.recommendations'");
        mvc.perform(auth(get("/api/v1/student/roadmap/recommendations"), token)).andExpect(status().isNotFound());
        view(token).andExpect(status().isOk()).andExpect(jsonPath("$.configured").value(false));
    }

    @Test
    void withoutAnAnalysisThePlanCannotStart() throws Exception {
        String token = student("rm2@college.edu", "21CS952");
        setup(token, 6, null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.analysis").exists());
        view(token).andExpect(jsonPath("$.configured").value(false));
    }

    @Test
    void theSetupIsValidated() throws Exception {
        String token = student("rm3@college.edu", "21CS953");
        analyze(token);
        setup(token, 1, null).andExpect(status().isBadRequest());
        setup(token, 41, null).andExpect(status().isBadRequest());
        setup(token, 6, LocalDate.now().minusDays(1)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.targetDate").exists());
        setup(token, 6, LocalDate.now().plusWeeks(40)).andExpect(status().isBadRequest());
    }

    @Test
    void thePlanStartsWithCoreGapsNeverSchedulesSkillsTheStudentHasAndRespectsTheHours() throws Exception {
        String token = student("rm4@college.edu", "21CS954");
        analyze(token);
        setup(token, 6, LocalDate.now().plusWeeks(8)).andExpect(status().isOk())
                .andExpect(jsonPath("$.configured").value(true))
                .andExpect(jsonPath("$.settings.weeklyHours").value(6));
        String body = plan(token);

        List<String> week1 = JsonPath.read(body, "$.weeks[0].tasks[*].title");
        // the three core gaps of the sample resume come first: Algorithms, Data Structures, Database Design
        assertThat(week1.get(0)).matches("(?i).*(algorithms|data structures|database design).*");
        // Python, Docker and Git are applied in the sample resume: never a task for them
        List<String> all = JsonPath.read(body, "$.weeks[*].tasks[*].ref");
        assertThat(all).doesNotContain("python", "docker", "git", "sql", "rest-api", "unit-testing");
        // no week is planned for more than the weekly hours
        List<Integer> planned = JsonPath.read(body, "$.weeks[*].plannedMinutes");
        assertThat(planned).isNotEmpty().allSatisfy(m -> assertThat(m).isLessThanOrEqualTo(6 * 60));
        assertThat((Integer) JsonPath.read(body, "$.taskCount")).isPositive();
        assertThat((Integer) JsonPath.read(body, "$.doneCount")).isZero();
    }

    @Test
    void aStudentSeesOnlyTheirOwnPlan() throws Exception {
        String a = student("rm5a@college.edu", "21CS955");
        String b = student("rm5b@college.edu", "21CS956");
        analyze(a);
        setup(a, 6, null).andExpect(status().isOk());
        String taskOfA = JsonPath.read(plan(a), "$.weeks[0].tasks[0].id");

        view(b).andExpect(status().isOk()).andExpect(jsonPath("$.configured").value(false));
        mvc.perform(auth(patch("/api/v1/student/roadmap/tasks/" + taskOfA), b)
                .contentType(MediaType.APPLICATION_JSON).content("{\"done\":true}"))
                .andExpect(status().isNotFound());
        mvc.perform(auth(post("/api/v1/student/roadmap/replan"), b)).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM roadmap_task WHERE status = 'done'", Integer.class))
                .isZero();
    }

    @Test
    void onlyStudentsUseTheStudentEndpoint() throws Exception {
        insertUser("teach@college.edu", "FACULTY", "ACTIVE");
        String teacher = accessTokenFor("teach@college.edu");
        view(teacher).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/student/roadmap")).andExpect(status().isUnauthorized());
    }

    @Test
    void aTaskCanBeTickedAndUntickedByHand() throws Exception {
        String token = student("rm6@college.edu", "21CS957");
        analyze(token);
        setup(token, 6, null).andExpect(status().isOk());
        String id = JsonPath.read(plan(token), "$.weeks[0].tasks[0].id");
        String path = "/api/v1/student/roadmap/tasks/" + id;

        mvc.perform(auth(patch(path), token).contentType(MediaType.APPLICATION_JSON).content("{\"done\":true}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.doneCount").value(1))
                .andExpect(jsonPath("$.weeks[0].tasks[0].doneBy").value("manual"));
        mvc.perform(auth(patch(path), token).contentType(MediaType.APPLICATION_JSON).content("{\"done\":false}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.doneCount").value(0));
        mvc.perform(auth(patch(path), token).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void aTaskDoneFromActivityCannotBeUnticked() throws Exception {
        String token = student("rm7@college.edu", "21CS958");
        analyze(token);
        setup(token, 6, null).andExpect(status().isOk());
        String id = JsonPath.read(plan(token), "$.weeks[0].tasks[0].id");
        jdbc.update("UPDATE roadmap_task SET status = 'done', done_by = 'auto', done_at = now() WHERE id = ?::uuid", id);
        mvc.perform(auth(patch("/api/v1/student/roadmap/tasks/" + id), token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"done\":false}"))
                .andExpect(status().isConflict());
    }

    @Test
    void aSolvedProblemCompletesItsPracticeTask() throws Exception {
        String token = student("rm8@college.edu", "21CS959");
        analyze(token);
        jdbc.update("UPDATE feature_flag SET enabled = true WHERE key = 'coding.practice'");
        setup(token, 10, null).andExpect(status().isOk());
        String body = plan(token);
        List<String> refs = JsonPath.read(body, "$.weeks[*].tasks[?(@.kind=='practice')].ref");
        assertThat(refs).as("a plan with coding practice on has practice tasks").isNotEmpty();

        UUID student = jdbc.queryForObject("SELECT id FROM app_user WHERE email = ?", UUID.class,
                "rm8@college.edu");
        jdbc.update("INSERT INTO coding_submission (student_id, problem_id, language, code, verdict, passed, total, "
                + "results) VALUES (?, ?::uuid, 'python', 'x', 'accepted', 1, 1, '[]'::jsonb)", student, refs.get(0));

        String after = plan(token);
        List<String> done = JsonPath.read(after, "$.weeks[*].tasks[?(@.ref=='" + refs.get(0) + "')].status");
        assertThat(done).containsOnly("done");
        List<String> by = JsonPath.read(after, "$.weeks[*].tasks[?(@.ref=='" + refs.get(0) + "')].doneBy");
        assertThat(by).containsOnly("auto");
    }

    @Test
    void aSkillAddedInANewerAnalysisCompletesItsLearnTask() throws Exception {
        String token = student("rm9@college.edu", "21CS960");
        analyze(token);
        setup(token, 10, null).andExpect(status().isOk());
        assertThat((List<String>) JsonPath.read(plan(token), "$.weeks[*].tasks[?(@.kind=='learn')].ref"))
                .contains("algorithms");

        String second = analyze(token);
        mvc.perform(auth(patch("/api/v1/resumes/analyses/" + second + "/skills"), token)
                .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(Map.of(
                        "confirmedSkillIds", List.of(), "removedSkillIds", List.of(),
                        "addedSkillIds", List.of("algorithms")))))
                .andExpect(status().isOk());

        String after = plan(token);
        List<String> status = JsonPath.read(after, "$.weeks[*].tasks[?(@.ref=='algorithms' && @.kind=='learn')].status");
        assertThat(status).isNotEmpty().containsOnly("done");
    }

    @Test
    void replanningKeepsDoneTasksAndMovesMissedOnes() throws Exception {
        String token = student("rm10@college.edu", "21CS961");
        analyze(token);
        setup(token, 12, null).andExpect(status().isOk());
        String body = plan(token);
        String first = JsonPath.read(body, "$.weeks[0].tasks[0].id");
        String firstRef = JsonPath.read(body, "$.weeks[0].tasks[0].ref");
        mvc.perform(auth(patch("/api/v1/student/roadmap/tasks/" + first), token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"done\":true}")).andExpect(status().isOk());

        // the plan began two weeks ago, so week 1 is in the past and its open tasks were missed
        jdbc.update("UPDATE roadmap_plan SET starts_on = starts_on - 14");
        String replanned = mvc.perform(auth(post("/api/v1/student/roadmap/replan"), token))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();

        List<String> doneRefs = JsonPath.read(replanned, "$.weeks[*].tasks[?(@.status=='done')].ref");
        assertThat(doneRefs).contains(firstRef);
        int current = JsonPath.read(replanned, "$.settings.currentWeek");
        assertThat(current).isEqualTo(3);
        // nothing still to do is left in a week that has passed
        assertThat(jdbc.queryForObject("SELECT count(*) FROM roadmap_task WHERE moved_from = 1", Integer.class))
                .as("tasks that were missed in week 1 carry where they came from").isPositive();
        Integer oldOpen = jdbc.queryForObject(
                "SELECT count(*) FROM roadmap_task WHERE status = 'planned' AND week_no < 3", Integer.class);
        assertThat(oldOpen).isZero();
    }

    @Test
    void recommendationsAreTheNextTasksWithTheirReasonsAndLinks() throws Exception {
        String token = student("rm11@college.edu", "21CS962");
        analyze(token);
        setup(token, 6, null).andExpect(status().isOk());
        mvc.perform(auth(get("/api/v1/student/roadmap/recommendations"), token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(org.hamcrest.Matchers.allOf(
                        org.hamcrest.Matchers.greaterThanOrEqualTo(1), org.hamcrest.Matchers.lessThanOrEqualTo(5))))
                .andExpect(jsonPath("$[0].reason").isNotEmpty())
                .andExpect(jsonPath("$[0].to").isNotEmpty())
                .andExpect(jsonPath("$[0].overdue").value(false));
    }

    @Test
    void aStudentWithNoPlanGetsNoRecommendations() throws Exception {
        String token = student("rm12@college.edu", "21CS963");
        mvc.perform(auth(get("/api/v1/student/roadmap/recommendations"), token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void notesAreGeneratedStoredCountedAndSentNothingButThePlan() throws Exception {
        AiStub.SHARED.llmEnabled(true);
        String token = student("rm13@college.edu", "21CS964");
        analyze(token);
        setup(token, 6, null).andExpect(status().isOk());
        view(token).andExpect(jsonPath("$.notesAvailable").value(true)).andExpect(jsonPath("$.notes").doesNotExist())
                .andExpect(jsonPath("$.notesLeftToday").value(2));

        mvc.perform(auth(post("/api/v1/student/roadmap/notes"), token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ok"))
                .andExpect(jsonPath("$.view.notes.summary").isNotEmpty())
                .andExpect(jsonPath("$.view.notes.weekTips[0].week").value(1))
                .andExpect(jsonPath("$.view.notes.dropped").value(1))
                .andExpect(jsonPath("$.view.notesLeftToday").value(1));
        // the saved notes come back on a plain reload, without another model call
        view(token).andExpect(jsonPath("$.notes.summary").isNotEmpty()).andExpect(jsonPath("$.notesLeftToday").value(1));
        assertThat(AiStub.SHARED.notesRequests()).hasSize(1);

        String sent = AiStub.SHARED.notesRequests().get(0);
        assertThat(sent).contains("\"tasks\":[").contains("\"week\":1").contains("\"skill_id\"")
                .doesNotContain("\"resume_text\"").doesNotContain("\"raw_text\"")
                .doesNotContain(AiStub.sampleResume().substring(0, 60)).doesNotContain("rm13@college.edu");
    }

    @Test
    void notesShareTheDailyLimitAndAreRefusedWhenItIsUsedUp() throws Exception {
        AiStub.SHARED.llmEnabled(true);
        String token = student("rm14@college.edu", "21CS965");
        analyze(token);
        setup(token, 6, null).andExpect(status().isOk());
        mvc.perform(auth(post("/api/v1/student/roadmap/notes"), token)).andExpect(status().isOk());
        mvc.perform(auth(post("/api/v1/student/roadmap/notes"), token)).andExpect(status().isOk());
        mvc.perform(auth(post("/api/v1/student/roadmap/notes"), token)).andExpect(status().isTooManyRequests());
        assertThat(AiStub.SHARED.notesRequests()).hasSize(2);
    }

    @Test
    void notesAreDisabledWithoutAModelAndCostNothingWhenTheProviderIsLimited() throws Exception {
        String token = student("rm15@college.edu", "21CS966");
        analyze(token);
        setup(token, 6, null).andExpect(status().isOk());
        // the analyzer has no model key
        mvc.perform(auth(post("/api/v1/student/roadmap/notes"), token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("disabled")).andExpect(jsonPath("$.view.notes").doesNotExist());
        view(token).andExpect(jsonPath("$.notesAvailable").value(false));
        assertThat(AiStub.SHARED.notesRequests()).isEmpty();

        AiStub.SHARED.llmEnabled(true);
        AiStub.SHARED.notesStatus("rate_limited");
        mvc.perform(auth(post("/api/v1/student/roadmap/notes"), token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("rate_limited"))
                .andExpect(jsonPath("$.view.notesLeftToday").value(2));
    }

    @Test
    void theAiNotesFlagOffMakesTheEndpointNotFoundAndTheRoadmapStillWorks() throws Exception {
        AiStub.SHARED.llmEnabled(true);
        String token = student("rm16@college.edu", "21CS967");
        analyze(token);
        setup(token, 6, null).andExpect(status().isOk());
        jdbc.update("UPDATE feature_flag SET enabled = false WHERE key = 'learning.ai_plan'");
        mvc.perform(auth(post("/api/v1/student/roadmap/notes"), token)).andExpect(status().isNotFound());
        view(token).andExpect(status().isOk()).andExpect(jsonPath("$.notesAvailable").value(false))
                .andExpect(jsonPath("$.taskCount").isNumber());
    }

    @Test
    void aTeacherSeesOnlyAssignedStudentsRoadmapsAndChangesNothing() throws Exception {
        String token = student("rm17@college.edu", "21CS968");
        analyze(token);
        setup(token, 6, null).andExpect(status().isOk());
        UUID studentId = jdbc.queryForObject("SELECT id FROM app_user WHERE email = ?", UUID.class,
                "rm17@college.edu");
        UUID teacherId = insertUser("mentor@college.edu", "FACULTY", "ACTIVE");
        insertUser("other@college.edu", "FACULTY", "ACTIVE");
        String mentor = accessTokenFor("mentor@college.edu");
        String other = accessTokenFor("other@college.edu");
        jdbc.update("INSERT INTO faculty_assignment (faculty_id, student_id) VALUES (?, ?)", teacherId, studentId);

        mvc.perform(auth(get("/api/v1/faculty/roadmaps/" + studentId), mentor)).andExpect(status().isOk())
                .andExpect(jsonPath("$.configured").value(true)).andExpect(jsonPath("$.notesAvailable").value(false));
        mvc.perform(auth(get("/api/v1/faculty/roadmaps/" + studentId), other)).andExpect(status().isNotFound());
        mvc.perform(auth(get("/api/v1/faculty/roadmaps/" + studentId), token)).andExpect(status().isForbidden());
        mvc.perform(auth(get("/api/v1/faculty/roadmaps/" + UUID.randomUUID()), mentor))
                .andExpect(status().isNotFound());
    }
}
