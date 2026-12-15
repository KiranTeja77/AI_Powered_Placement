package com.placewise.api.resume;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.placewise.api.support.AiStub;
import com.placewise.api.support.IntegrationTestBase;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/** AI career advice against PostgreSQL, with the analyzer replaced by an HTTP stub. */
@TestPropertySource(properties = "app.llm.daily-limit=3")
class RoleAdviceControllerIntegrationTest extends IntegrationTestBase {

    @Autowired JsonMapper mapper;

    private String student(String email, String rollNo) throws Exception {
        register(email, rollNo);
        return accessTokenFor(email);
    }

    private static MockHttpServletRequestBuilder auth(MockHttpServletRequestBuilder request, String token) {
        return request.header("Authorization", "Bearer " + token);
    }

    private String analysis(String token) throws Exception {
        String body = mapper.writeValueAsString(Map.of("text", AiStub.sampleResume(),
                "targetRoles", List.of("backend-developer")));
        String json = mvc.perform(auth(post("/api/v1/resumes/analyze"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.id");
    }

    private ResultActions advice(String token, String id, boolean refresh) throws Exception {
        return mvc.perform(auth(post("/api/v1/resumes/analyses/" + id + "/role-advice"
                + (refresh ? "?refresh=true" : "")), token));
    }

    private ResultActions saved(String token, String id) throws Exception {
        return mvc.perform(auth(get("/api/v1/resumes/analyses/" + id + "/role-advice"), token));
    }

    private void on() {
        AiStub.SHARED.reset();
        AiStub.SHARED.llmEnabled(true);
    }

    @Test
    void adviceIsGeneratedSavedAndReloadedWithoutCallingTheModelAgain() throws Exception {
        on();
        String token = student("adv1@college.edu", "21CS940");
        String id = analysis(token);

        saved(token, id).andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.advice").doesNotExist()).andExpect(jsonPath("$.remainingToday").value(3));

        advice(token, id, false).andExpect(status().isOk())
                .andExpect(jsonPath("$.advice.status").value("ok"))
                .andExpect(jsonPath("$.advice.recommendations.length()").value(2))
                .andExpect(jsonPath("$.advice.recommendations[0].catalogueRoleId").value("backend-developer"))
                .andExpect(jsonPath("$.advice.recommendations[0].reasons[0].skillIds[0]").value("python"))
                .andExpect(jsonPath("$.advice.recommendations[1].catalogueRoleId").value("outside_catalogue"))
                .andExpect(jsonPath("$.advice.dropped").value(1))
                .andExpect(jsonPath("$.advice.downgraded").value(1))
                .andExpect(jsonPath("$.advice.recommendations[0].fit").value("possible"))
                .andExpect(jsonPath("$.advice.recommendations[0].downgradedFrom").value("strong"))
                .andExpect(jsonPath("$.generatedAt").isNotEmpty())
                .andExpect(jsonPath("$.remainingToday").value(2));

        // reloading and asking again both return the saved advice: one call, one use of the limit
        saved(token, id).andExpect(jsonPath("$.advice.recommendations.length()").value(2))
                .andExpect(jsonPath("$.remainingToday").value(2));
        advice(token, id, false).andExpect(jsonPath("$.remainingToday").value(2));
        assertThat(AiStub.SHARED.adviceRequests()).hasSize(1);
        assertThat(jdbc.queryForObject("select count(*) from role_advice", Integer.class)).isEqualTo(1);
    }

    @Test
    void theAnalyzerIsSentTheStructuredAnalysisAndNeverTheResumeText() throws Exception {
        on();
        String token = student("adv2@college.edu", "21CS941");
        String id = analysis(token);
        advice(token, id, false).andExpect(status().isOk());

        String sent = AiStub.SHARED.adviceRequests().get(0);
        assertThat(sent).contains("\"skills\":[").contains("\"id\":\"python\"").contains("\"snippets\":[").contains("\"section\":\"projects\"")
                .contains("\"best_fit\":[").contains("\"role_id\":\"backend-developer\"")
                .contains("\"sections\":[");
        // each sentence is {"text", "section"}; there is no top-level resume text field
        assertThat(sent).doesNotContain("\"resume_text\"").doesNotContain("\"raw_text\"")
                .doesNotContain(AiStub.sampleResume().substring(0, 60));
    }

    @Test
    void refreshAsksAgainAndCountsTowardTheDailyLimit() throws Exception {
        on();
        String token = student("adv3@college.edu", "21CS942");
        String id = analysis(token);
        advice(token, id, false).andExpect(jsonPath("$.remainingToday").value(2));
        advice(token, id, true).andExpect(jsonPath("$.remainingToday").value(1));
        advice(token, id, true).andExpect(jsonPath("$.remainingToday").value(0));
        assertThat(AiStub.SHARED.adviceRequests()).hasSize(3);

        // the limit is 3 a day: the fourth call is refused, with when it lifts, and the model is not called
        advice(token, id, true).andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
        assertThat(AiStub.SHARED.adviceRequests()).hasSize(3);
        // the saved advice can still be read
        saved(token, id).andExpect(status().isOk()).andExpect(jsonPath("$.advice.status").value("ok"))
                .andExpect(jsonPath("$.remainingToday").value(0));
    }

    @Test
    void theLimitIsPerStudent() throws Exception {
        on();
        String a = student("adv4a@college.edu", "21CS943");
        String b = student("adv4b@college.edu", "21CS944");
        String idA = analysis(a);
        String idB = analysis(b);
        for (int i = 0; i < 3; i++) {
            advice(a, idA, true).andExpect(status().isOk());
        }
        advice(a, idA, true).andExpect(status().isTooManyRequests());
        advice(b, idB, false).andExpect(status().isOk()).andExpect(jsonPath("$.remainingToday").value(2));
    }

    @Test
    void anotherStudentCannotReadOrRequestAdvice() throws Exception {
        on();
        String owner = student("adv5a@college.edu", "21CS945");
        String other = student("adv5b@college.edu", "21CS946");
        String id = analysis(owner);
        advice(owner, id, false).andExpect(status().isOk());
        AiStub.SHARED.reset();
        AiStub.SHARED.llmEnabled(true);

        saved(other, id).andExpect(status().isForbidden());
        advice(other, id, false).andExpect(status().isForbidden());
        advice(other, id, true).andExpect(status().isForbidden());
        assertThat(AiStub.SHARED.adviceRequests()).isEmpty();
        mvc.perform(get("/api/v1/resumes/analyses/" + id + "/role-advice")).andExpect(status().isUnauthorized());
    }

    @Test
    void whenTheModelIsOffTheCardIsDisabledAndNothingIsCalledOrCounted() throws Exception {
        AiStub.SHARED.reset(); // llm_enabled is false
        String token = student("adv6@college.edu", "21CS947");
        String id = analysis(token);
        saved(token, id).andExpect(jsonPath("$.enabled").value(false));
        advice(token, id, false).andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(false))
                .andExpect(jsonPath("$.advice").doesNotExist()).andExpect(jsonPath("$.remainingToday").value(3));
        assertThat(AiStub.SHARED.adviceRequests()).isEmpty();
        assertThat(jdbc.queryForObject("select count(*) from llm_call", Integer.class)).isZero();
    }

    @Test
    void aProviderLimitOrOutageIsAStateOfTheCardAndIsNotSavedOrCounted() throws Exception {
        on();
        String token = student("adv7@college.edu", "21CS948");
        String id = analysis(token);

        AiStub.SHARED.adviceStatus("rate_limited");
        advice(token, id, false).andExpect(status().isOk()).andExpect(jsonPath("$.advice.status").value("rate_limited"))
                .andExpect(jsonPath("$.advice.recommendations.length()").value(0))
                .andExpect(jsonPath("$.remainingToday").value(3));
        AiStub.SHARED.adviceStatus("ok");
        AiStub.SHARED.mode(AiStub.Mode.ERROR_500);
        advice(token, id, false).andExpect(status().isOk()).andExpect(jsonPath("$.advice.status").value("unavailable"))
                .andExpect(jsonPath("$.remainingToday").value(3));
        assertThat(jdbc.queryForObject("select count(*) from role_advice", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from llm_call", Integer.class)).isZero();
    }

    @Test
    void aFailedRefreshKeepsTheEarlierAdvice() throws Exception {
        on();
        String token = student("adv8@college.edu", "21CS949");
        String id = analysis(token);
        advice(token, id, false).andExpect(status().isOk());
        AiStub.SHARED.adviceStatus("rate_limited");
        advice(token, id, true).andExpect(jsonPath("$.advice.status").value("rate_limited"));
        saved(token, id).andExpect(jsonPath("$.advice.status").value("ok"))
                .andExpect(jsonPath("$.advice.recommendations.length()").value(2));
    }

    @Test
    void editingSkillsMakesTheSavedAdviceStale() throws Exception {
        on();
        String token = student("adv9@college.edu", "21CS950");
        String id = analysis(token);
        advice(token, id, false).andExpect(status().isOk());
        saved(token, id).andExpect(jsonPath("$.advice.status").value("ok"));

        // the analyzer stub's /revise answers; any edit changes the analysis after the advice was written
        mvc.perform(auth(patch("/api/v1/resumes/analyses/" + id + "/skills"), token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(Map.of("confirmedSkillIds", List.of("kubernetes"),
                        "removedSkillIds", List.of(), "addedSkillIds", List.of()))))
                .andExpect(status().isOk());
        saved(token, id).andExpect(jsonPath("$.advice").doesNotExist()).andExpect(jsonPath("$.enabled").value(true));
    }

    @Test
    void deletingTheAnalysisDeletesItsAdvice() throws Exception {
        on();
        String token = student("adv10@college.edu", "21CS951");
        String id = analysis(token);
        advice(token, id, false).andExpect(status().isOk());
        mvc.perform(auth(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .delete("/api/v1/resumes/analyses/" + id), token)).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("select count(*) from role_advice", Integer.class)).isZero();
    }
}
