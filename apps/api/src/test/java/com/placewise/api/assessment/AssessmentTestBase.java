package com.placewise.api.assessment;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.jayway.jsonpath.JsonPath;
import com.placewise.api.support.IntegrationTestBase;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/** Shared set-up for the assessment tests: flags on, two teachers, students and a small bank. */
abstract class AssessmentTestBase extends IntegrationTestBase {

    @Autowired JsonMapper mapper;

    protected String faculty;
    protected String otherFaculty;

    @BeforeEach
    void switchOnAssessments() throws Exception {
        jdbc.update("UPDATE feature_flag SET enabled = true WHERE key IN "
                + "('assessments.question_bank', 'assessments.mock_tests', 'assessments.results')");
        insertUser("teacher@college.edu", "FACULTY", "ACTIVE");
        insertUser("teacher2@college.edu", "FACULTY", "ACTIVE");
        faculty = accessTokenFor("teacher@college.edu");
        otherFaculty = accessTokenFor("teacher2@college.edu");
    }

    protected String student(String email, String rollNo) throws Exception {
        register(email, rollNo);
        return accessTokenFor(email);
    }

    protected static MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder request, String token) {
        return request.header("Authorization", "Bearer " + token);
    }

    protected ResultActions postBody(String url, String token, Object body) throws Exception {
        return mvc.perform(as(post(url), token).contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(body)));
    }

    protected ResultActions putBody(String url, String token, Object body) throws Exception {
        return mvc.perform(as(put(url), token).contentType(MediaType.APPLICATION_JSON)
                .content(mapper.writeValueAsString(body)));
    }

    protected ResultActions getAs(String url, String token) throws Exception {
        return mvc.perform(as(get(url), token));
    }

    protected static String id(ResultActions result) throws Exception {
        return JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.id");
    }

    protected static String field(ResultActions result, String path) throws Exception {
        Object value = JsonPath.read(result.andReturn().getResponse().getContentAsString(), path);
        return String.valueOf(value);
    }

    /** A valid single-choice question: the second option is right. */
    protected Map<String, Object> singleChoice(String topic, String marks) {
        return Map.ofEntries(Map.entry("type", "mcq_single"), Map.entry("text", "Which option is the right one here?"),
                Map.entry("topic", topic), Map.entry("difficulty", "easy"), Map.entry("marks", marks),
                Map.entry("explanation", "The second option is right because the test says so."),
                Map.entry("options", List.of(Map.of("text", "Wrong one", "correct", false),
                        Map.of("text", "Right one", "correct", true), Map.of("text", "Other one", "correct", false))));
    }

    protected Map<String, Object> multiChoice(String topic, String marks) {
        return Map.ofEntries(Map.entry("type", "mcq_multi"), Map.entry("text", "Which options are right here?"),
                Map.entry("topic", topic), Map.entry("difficulty", "medium"), Map.entry("marks", marks),
                Map.entry("explanation", "The first and third options are right."),
                Map.entry("options", List.of(Map.of("text", "Alpha", "correct", true),
                        Map.of("text", "Beta", "correct", false), Map.of("text", "Gamma", "correct", true))));
    }

    protected Map<String, Object> numeric(String topic, String marks) {
        return Map.ofEntries(Map.entry("type", "numeric"), Map.entry("text", "What is five times two, as a number?"),
                Map.entry("topic", topic), Map.entry("difficulty", "easy"), Map.entry("marks", marks),
                Map.entry("explanation", "Five times two is ten."), Map.entry("numericAnswer", "10"),
                Map.entry("tolerance", "0.5"));
    }

    protected Map<String, Object> shortAnswer(String topic, String marks) {
        return Map.ofEntries(Map.entry("type", "short_answer"), Map.entry("text", "Name the structure used for undo."),
                Map.entry("topic", topic), Map.entry("difficulty", "easy"), Map.entry("marks", marks),
                Map.entry("explanation", "A stack keeps the latest change on top."),
                Map.entry("acceptedAnswers", List.of("stack")));
    }

    protected String createQuestion(String token, Map<String, Object> body) throws Exception {
        return id(postBody("/api/v1/faculty/questions", token, body)
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isCreated()));
    }

    protected Map<String, Object> assessmentBody(String title, Instant start, Instant end, int minutes,
            String total, int maxAttempts, UUID department, List<Map<String, Object>> picks) {
        Map<String, Object> body = new java.util.HashMap<>();
        body.put("title", title);
        body.put("track", "technical");
        body.put("departmentId", department);
        body.put("durationMinutes", minutes);
        body.put("totalMarks", total);
        body.put("startsAt", start.toString());
        body.put("endsAt", end.toString());
        body.put("sections", List.of(Map.of("id", "s1", "name", "Part A")));
        body.put("questions", picks);
        body.put("proctoring", Map.of("fullScreenRequired", false, "tabSwitchLogging", false, "cameraRequired", false,
                "microphoneRequired", false, "warningThreshold", 3));
        body.put("maxAttempts", maxAttempts);
        return body;
    }

    protected static Map<String, Object> pick(String questionId, String marks) {
        return Map.of("questionId", questionId, "sectionId", "s1", "marks", marks);
    }

    protected static Instant hoursFromNow(long hours) {
        return Instant.now().plus(hours, ChronoUnit.HOURS);
    }
}
