package com.placewise.api.coding;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.placewise.api.support.IntegrationTestBase;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.json.JsonMapper;

/** Shared set-up for the coding tests: the flags on, a teacher, an admin, and a small problem to solve. */
abstract class CodingTestBase extends IntegrationTestBase {

    @Autowired JsonMapper mapper;
    @Autowired RunnerReadiness readiness;

    protected String faculty;
    protected String admin;

    @BeforeEach
    void switchOnCoding() throws Exception {
        // every test starts as a freshly booted API that has not yet checked the runner
        readiness.reset();
        jdbc.update("UPDATE feature_flag SET enabled = true WHERE key IN ('coding.practice', 'coding.authoring')");
        jdbc.update("DELETE FROM coding_problem WHERE seed_key IS NULL");
        insertUser("teacher@college.edu", "FACULTY", "ACTIVE");
        insertUser("boss@college.edu", "ADMIN", "ACTIVE");
        faculty = accessTokenFor("teacher@college.edu");
        admin = accessTokenFor("boss@college.edu");
    }

    protected String student(String email, String rollNo) throws Exception {
        register(email, rollNo);
        return accessTokenFor(email);
    }

    protected ResultActions send(String method, String url, String token, Object body) throws Exception {
        var request = switch (method) {
            case "POST" -> post(url);
            case "PUT" -> put(url);
            case "DELETE" -> delete(url);
            default -> get(url);
        };
        request.header("Authorization", "Bearer " + token);
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(mapper.writeValueAsString(body));
        }
        return mvc.perform(request);
    }

    protected ResultActions getAs(String url, String token) throws Exception {
        return send("GET", url, token, null);
    }

    protected ResultActions postBody(String url, String token, Object body) throws Exception {
        return send("POST", url, token, body);
    }

    protected static String field(ResultActions result, String path) throws Exception {
        Object value = JsonPath.read(result.andReturn().getResponse().getContentAsString(), path);
        return String.valueOf(value);
    }

    protected static Map<String, Object> test(boolean sample, String input, String output) {
        return Map.of("sample", sample, "input", input, "output", output);
    }

    /** A valid problem: add two numbers. Two samples and three hidden tests. */
    protected Map<String, Object> problem(String title, String status) {
        return Map.of("title", title, "statement", "Read two integers and print their sum.",
                "constraints", "-1000 <= a, b <= 1000", "difficulty", "easy", "topics", List.of("arrays"),
                "similarUrl", "https://example.org/practice/add", "status", status,
                "tests", List.of(test(true, "1 2\n", "3\n"), test(true, "5 5\n", "10\n"),
                        test(false, "10 20\n", "30\n"), test(false, "-3 3\n", "0\n"), test(false, "4711 1234\n", "5945\n")));
    }

    protected String createProblem(String title) throws Exception {
        return field(postBody("/api/v1/coding/manage/problems", faculty, problem(title, "published"))
                .andExpect(status().isCreated()), "$.id");
    }

    protected static Map<String, Object> code(String language, String source) {
        return Map.of("language", language, "code", source);
    }
}
