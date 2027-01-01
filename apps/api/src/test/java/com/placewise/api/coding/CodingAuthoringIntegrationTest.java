package com.placewise.api.coding;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Writing problems and tests, and removing a submission. */
class CodingAuthoringIntegrationTest extends CodingTestBase {

    private static final String MANAGE = "/api/v1/coding/manage/problems";

    @Test
    void authoringIsUnreachableWhenItsFlagIsOffAndRefusedToStudents() throws Exception {
        jdbc.update("UPDATE feature_flag SET enabled = false WHERE key = 'coding.authoring'");
        getAs(MANAGE, faculty).andExpect(status().isNotFound());
        jdbc.update("UPDATE feature_flag SET enabled = true WHERE key = 'coding.authoring'");
        String token = student("a@college.edu", "21CS001");
        getAs(MANAGE, token).andExpect(status().isForbidden());
        postBody(MANAGE, token, problem("Nope", "published")).andExpect(status().isForbidden());
    }

    @Test
    void authoringNeedsPracticeToBeOnToo() throws Exception {
        // the feature manager keeps this true by turning children off with their parent
        jdbc.update("UPDATE feature_flag SET enabled = false WHERE key = 'coding.practice'");
        getAs(MANAGE, faculty).andExpect(status().isNotFound());
    }

    @Test
    void facultyAndAdminsCreateReadEditAndDeleteAProblemWithItsHiddenTests() throws Exception {
        String id = field(postBody(MANAGE, faculty, problem("Add two numbers", "published"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.source").value("faculty"))
                .andExpect(jsonPath("$.editable").value(true)).andExpect(jsonPath("$.tests.length()").value(5)),
                "$.id");
        // the person who wrote them sees the hidden tests
        getAs(MANAGE + "/" + id, faculty).andExpect(jsonPath("$.tests[2].sample").value(false))
                .andExpect(jsonPath("$.tests[2].input").value("10 20\n"));
        getAs(MANAGE, faculty).andExpect(jsonPath("$[?(@.id == '" + id + "')].hiddenTests").value(3));
        // an admin may edit it too
        Map<String, Object> changed = new HashMap<>(problem("Add two numbers, v2", "published"));
        send("PUT", MANAGE + "/" + id, admin, changed).andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Add two numbers, v2"));
        send("DELETE", MANAGE + "/" + id, faculty, null).andExpect(status().isNoContent());
        getAs(MANAGE + "/" + id, faculty).andExpect(status().isNotFound());
    }

    @Test
    void anotherTeacherCannotEditOrDeleteYourProblem() throws Exception {
        String id = createProblem("Add two numbers");
        insertUser("other@college.edu", "FACULTY", "ACTIVE");
        String other = accessTokenFor("other@college.edu");
        send("PUT", MANAGE + "/" + id, other, problem("Hijack", "published")).andExpect(status().isForbidden());
        send("DELETE", MANAGE + "/" + id, other, null).andExpect(status().isForbidden());
    }

    @Test
    void theStarterProblemsAreReadOnly() throws Exception {
        UUID seeded = jdbc.queryForObject("""
                INSERT INTO coding_problem (seed_key, title, statement, difficulty, topics, starter_code)
                VALUES ('test-seed', 'Starter', 's', 'easy', '{arrays}', '{}') RETURNING id""", UUID.class);
        try {
            getAs(MANAGE + "/" + seeded, admin).andExpect(jsonPath("$.editable").value(false))
                    .andExpect(jsonPath("$.source").value("seed"));
            send("PUT", MANAGE + "/" + seeded, admin, problem("Changed", "published")).andExpect(status().isForbidden());
            send("DELETE", MANAGE + "/" + seeded, admin, null).andExpect(status().isForbidden());
        } finally {
            jdbc.update("DELETE FROM coding_problem WHERE id = ?", seeded);
        }
    }

    @Test
    void aProblemNeedsSamplesAndAtLeastOneHiddenTest() throws Exception {
        Map<String, Object> noHidden = new HashMap<>(problem("X", "published"));
        noHidden.put("tests", List.of(test(true, "1 2", "3")));
        postBody(MANAGE, faculty, noHidden).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.tests").exists());
        Map<String, Object> noSample = new HashMap<>(problem("X", "published"));
        noSample.put("tests", List.of(test(false, "1 2", "3")));
        postBody(MANAGE, faculty, noSample).andExpect(status().isBadRequest());
        Map<String, Object> blankOutput = new HashMap<>(problem("X", "published"));
        blankOutput.put("tests", List.of(test(true, "1 2", " "), test(false, "1 2", "3")));
        postBody(MANAGE, faculty, blankOutput).andExpect(status().isBadRequest());
    }

    @Test
    void theSimilarPracticeLinkMustBeAWebAddress() throws Exception {
        Map<String, Object> bad = new HashMap<>(problem("X", "published"));
        bad.put("similarUrl", "javascript:alert(1)");
        postBody(MANAGE, faculty, bad).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.similarUrl").exists());
        Map<String, Object> none = new HashMap<>(problem("X", "published"));
        none.put("similarUrl", "");
        postBody(MANAGE, faculty, none).andExpect(status().isCreated()).andExpect(jsonPath("$.similarUrl").doesNotExist());
    }

    @Test
    void difficultyAndStatusMustBeKnownValues() throws Exception {
        Map<String, Object> bad = new HashMap<>(problem("X", "published"));
        bad.put("difficulty", "impossible");
        bad.put("status", "maybe");
        postBody(MANAGE, faculty, bad).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.difficulty").exists()).andExpect(jsonPath("$.errors.status").exists());
    }

    @Test
    void aProblemStudentsHaveSubmittedToCannotBeDeletedOnlyUnpublished() throws Exception {
        String id = createProblem("Add two numbers");
        String token = student("a@college.edu", "21CS001");
        postBody("/api/v1/student/coding/problems/" + id + "/submit", token, code("python", "# PROGRAM:SUM"))
                .andExpect(status().isCreated());
        send("DELETE", MANAGE + "/" + id, faculty, null).andExpect(status().isConflict());
        send("PUT", MANAGE + "/" + id, faculty, problem("Add two numbers", "draft")).andExpect(status().isOk());
        getAs("/api/v1/student/coding/problems/" + id, token).andExpect(status().isNotFound());
    }

    @Test
    void onlyAnAdminCanListAndDeleteSubmissionsAndTheCodeGoesWithIt() throws Exception {
        String id = createProblem("Add two numbers");
        String token = student("a@college.edu", "21CS001");
        String submission = field(postBody("/api/v1/student/coding/problems/" + id + "/submit", token,
                code("python", "# PROGRAM:SUM")).andExpect(status().isCreated()), "$.id");

        getAs("/api/v1/admin/coding/submissions", faculty).andExpect(status().isForbidden());
        getAs("/api/v1/admin/coding/submissions", token).andExpect(status().isForbidden());
        getAs("/api/v1/admin/coding/submissions", admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.items[0].problemTitle").value("Add two numbers"))
                .andExpect(jsonPath("$.items[0].passed").value(5)).andExpect(jsonPath("$.items[0].code").doesNotExist());

        send("DELETE", "/api/v1/admin/coding/submissions/" + submission, faculty, null).andExpect(status().isForbidden());
        send("DELETE", "/api/v1/admin/coding/submissions/" + submission, admin, null).andExpect(status().isNoContent());
        send("DELETE", "/api/v1/admin/coding/submissions/" + submission, admin, null).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM coding_submission", Integer.class)).isZero();
    }

    @Test
    void deletingAStudentDeletesTheirSubmissions() throws Exception {
        String id = createProblem("Add two numbers");
        String token = student("a@college.edu", "21CS001");
        postBody("/api/v1/student/coding/problems/" + id + "/submit", token, code("python", "# PROGRAM:SUM"))
                .andExpect(status().isCreated());
        jdbc.update("DELETE FROM app_user WHERE email = 'a@college.edu'");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM coding_submission", Integer.class)).isZero();
    }

    @Test
    void anAdminCanFilterSubmissionsAndOnlyAnAdminOrTheOwnerCanReadTheCode() throws Exception {
        String id = createProblem("Add two numbers");
        String other = createProblem("Second problem");
        String ann = student("ann@college.edu", "21CS001");
        String bob = student("bob@college.edu", "21CS002");
        String annSubmission = field(postBody("/api/v1/student/coding/problems/" + id + "/submit", ann,
                code("python", "# PROGRAM:SUM")).andExpect(status().isCreated()), "$.id");
        postBody("/api/v1/student/coding/problems/" + id + "/submit", bob, code("python", "# PROGRAM:WRONG"))
                .andExpect(status().isCreated());
        postBody("/api/v1/student/coding/problems/" + other + "/submit", bob, code("python", "# PROGRAM:SUM"))
                .andExpect(status().isCreated());

        String base = "/api/v1/admin/coding/submissions";
        getAs(base, admin).andExpect(jsonPath("$.total").value(3));
        getAs(base + "?student=ann", admin).andExpect(jsonPath("$.total").value(1));
        getAs(base + "?student=21cs002", admin).andExpect(jsonPath("$.total").value(2));
        getAs(base + "?student=%25", admin).andExpect(jsonPath("$.total").value(0));
        getAs(base + "?problemId=" + id, admin).andExpect(jsonPath("$.total").value(2));
        getAs(base + "?verdict=wrong_answer", admin).andExpect(jsonPath("$.total").value(1));
        String today = java.time.LocalDate.now(java.time.ZoneOffset.UTC).toString();
        getAs(base + "?from=" + today + "&to=" + today, admin).andExpect(jsonPath("$.total").value(3));
        getAs(base + "?to=2000-01-01", admin).andExpect(jsonPath("$.total").value(0));
        getAs(base + "?size=2&page=1", admin).andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.total").value(3));

        // the code: the admin, and the student who wrote it, and nobody else
        getAs(base + "/" + annSubmission, admin).andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("# PROGRAM:SUM")).andExpect(jsonPath("$.rollNo").value("21CS001"));
        getAs(base + "/" + annSubmission, faculty).andExpect(status().isForbidden());
        getAs(base + "/" + annSubmission, bob).andExpect(status().isForbidden());
        getAs("/api/v1/student/coding/submissions/" + annSubmission, ann).andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("# PROGRAM:SUM"));
        getAs("/api/v1/student/coding/submissions/" + annSubmission, bob).andExpect(status().isNotFound());
        getAs("/api/v1/coding/manage/problems/" + id, faculty).andExpect(status().isOk())
                .andExpect(jsonPath("$.code").doesNotExist());
    }
}
