package com.placewise.api.resume;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.placewise.api.support.AiStub;
import com.placewise.api.support.AiStub.Mode;
import com.placewise.api.support.IntegrationTestBase;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/** Job description matches against PostgreSQL, with the analyzer replaced by an HTTP stub. */
class JdMatchControllerIntegrationTest extends IntegrationTestBase {

    private static final String JD = "Backend Developer\n" + "Requirements\n- Strong Python and SQL skills.\n"
            .repeat(10);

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
                "targetRoles", java.util.List.of("backend-developer")));
        String json = mvc.perform(auth(post("/api/v1/resumes/analyze"), token)
                .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.id");
    }

    private ResultActions match(String token, String analysisId, String text) throws Exception {
        return mvc.perform(auth(post("/api/v1/resumes/analyses/" + analysisId + "/jd-matches"), token)
                .contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(Map.of("text", text))));
    }

    @Test
    void matchesAreSavedListedReadAndDeleted() throws Exception {
        String token = student("jd@college.edu", "21CS930");
        String id = analysis(token);

        String created = match(token, id, JD).andExpect(status().isCreated())
                .andExpect(jsonPath("$.analysisId").value(id))
                .andExpect(jsonPath("$.text").value(JD))
                .andExpect(jsonPath("$.result.matchPercent").value(40.0))
                .andExpect(jsonPath("$.result.requirements.length()").value(4))
                .andExpect(jsonPath("$.result.requirements[0].skillId").value("docker"))
                .andExpect(jsonPath("$.result.requirements[0].sentence").value("Hands-on experience with Docker."))
                .andExpect(jsonPath("$.result.extra[0].name").value("Java"))
                .andExpect(jsonPath("$.result.semanticSimilarity").value(0.6025))
                .andExpect(jsonPath("$.result.requirements[0].semanticBest.similarity").isNumber())
                .andExpect(jsonPath("$.result.requirements[0].semanticBest.sentence").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        String matchId = JsonPath.read(created, "$.id");

        // the analyzer is sent the skills that count and the text, nothing else
        assertThat(AiStub.SHARED.jdMatchRequests()).singleElement().satisfies(sent -> {
            assertThat(sent).contains("\"jd_text\":").contains("\"skills\":[").contains("\"skill_id\":")
                    .contains("\"resume_text\":");
        });

        mvc.perform(auth(get("/api/v1/resumes/analyses/" + id + "/jd-matches"), token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(matchId))
                .andExpect(jsonPath("$[0].matchPercent").value(40.0))
                .andExpect(jsonPath("$[0].matched").value(1))
                .andExpect(jsonPath("$[0].partial").value(1))
                .andExpect(jsonPath("$[0].missing").value(2))
                .andExpect(jsonPath("$[0].total").value(4))
                .andExpect(jsonPath("$[0].preview").value("Backend Developer"));
        mvc.perform(auth(get("/api/v1/resumes/analyses/" + id + "/jd-matches/" + matchId), token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.text").value(JD));

        mvc.perform(auth(delete("/api/v1/resumes/analyses/" + id + "/jd-matches/" + matchId), token))
                .andExpect(status().isNoContent());
        mvc.perform(auth(get("/api/v1/resumes/analyses/" + id + "/jd-matches/" + matchId), token))
                .andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("select count(*) from jd_match", Integer.class)).isZero();
    }

    @Test
    void anotherStudentCannotReadOrAddToTheHistory() throws Exception {
        String owner = student("jdowner@college.edu", "21CS931");
        String other = student("jdother@college.edu", "21CS932");
        String id = analysis(owner);
        String matchId = JsonPath.read(match(owner, id, JD).andReturn().getResponse().getContentAsString(), "$.id");
        AiStub.SHARED.reset();

        match(other, id, JD).andExpect(status().isForbidden());
        mvc.perform(auth(get("/api/v1/resumes/analyses/" + id + "/jd-matches"), other))
                .andExpect(status().isForbidden());
        mvc.perform(auth(get("/api/v1/resumes/analyses/" + id + "/jd-matches/" + matchId), other))
                .andExpect(status().isForbidden());
        mvc.perform(auth(delete("/api/v1/resumes/analyses/" + id + "/jd-matches/" + matchId), other))
                .andExpect(status().isForbidden());
        assertThat(AiStub.SHARED.jdMatchRequests()).isEmpty();
        assertThat(jdbc.queryForObject("select count(*) from jd_match", Integer.class)).isEqualTo(1);
    }

    @Test
    void aMatchIdFromAnotherAnalysisIsNotFound() throws Exception {
        String token = student("jdtwo@college.edu", "21CS933");
        String first = analysis(token);
        String second = analysis(token);
        String matchId = JsonPath.read(match(token, first, JD).andReturn().getResponse().getContentAsString(), "$.id");
        mvc.perform(auth(get("/api/v1/resumes/analyses/" + second + "/jd-matches/" + matchId), token))
                .andExpect(status().isNotFound());
    }

    @Test
    void rejectsTextThatIsTooShortOrTooLong() throws Exception {
        String token = student("jdlen@college.edu", "21CS934");
        String id = analysis(token);
        match(token, id, "too short").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.text").exists());
        match(token, id, "x".repeat(8_001)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.text").exists());
        match(token, id, "x".repeat(8_000)).andExpect(status().isCreated());
        mvc.perform(auth(post("/api/v1/resumes/analyses/" + id + "/jd-matches"), token)
                .contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isBadRequest());
    }

    @Test
    void deletingTheAnalysisDeletesItsMatches() throws Exception {
        String token = student("jdcascade@college.edu", "21CS935");
        String id = analysis(token);
        match(token, id, JD).andExpect(status().isCreated());
        mvc.perform(auth(delete("/api/v1/resumes/analyses/" + id), token)).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("select count(*) from jd_match", Integer.class)).isZero();
    }

    @Test
    void whenTheAnalyzerFailsNothingIsSavedAndTheStudentGetsA503() throws Exception {
        String token = student("jdfail@college.edu", "21CS936");
        String id = analysis(token);
        for (Mode mode : new Mode[] {Mode.ERROR_500, Mode.DROP}) {
            AiStub.SHARED.mode(mode);
            match(token, id, JD).andExpect(status().isServiceUnavailable());
        }
        AiStub.SHARED.mode(Mode.OK);
        assertThat(jdbc.queryForObject("select count(*) from jd_match", Integer.class)).isZero();
    }

    @Test
    void onlyStudentsCanUseIt() throws Exception {
        mvc.perform(post("/api/v1/resumes/analyses/" + java.util.UUID.randomUUID() + "/jd-matches")
                .contentType(MediaType.APPLICATION_JSON).content("{\"text\":\"x\"}")).andExpect(status().isUnauthorized());
    }
}
