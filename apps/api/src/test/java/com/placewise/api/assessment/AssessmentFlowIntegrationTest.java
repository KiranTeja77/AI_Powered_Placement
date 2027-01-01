package com.placewise.api.assessment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

/** Building, publishing, taking and marking a test, end to end against PostgreSQL. */
class AssessmentFlowIntegrationTest extends AssessmentTestBase {

    private String q1;
    private String q2;
    private String q3;
    private String q4;

    /** One single choice (2), one multiple choice (2), one number (1) and one short answer (3): 8 marks. */
    private String publishedTest(String title, int maxAttempts, UUID department) throws Exception {
        q1 = createQuestion(faculty, singleChoice("Topic one", "2"));
        q2 = createQuestion(faculty, multiChoice("Topic one", "2"));
        q3 = createQuestion(faculty, numeric("Topic two", "1"));
        q4 = createQuestion(faculty, shortAnswer("Topic two", "3"));
        String id = id(postBody("/api/v1/faculty/assessments", faculty, assessmentBody(title, hoursFromNow(-1),
                hoursFromNow(24), 30, "8", maxAttempts, department,
                List.of(pick(q1, "2"), pick(q2, "2"), pick(q3, "1"), pick(q4, "3"))))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.published").value(false)));
        postBody("/api/v1/faculty/assessments/" + id + "/publish", faculty, Map.of()).andExpect(status().isOk())
                .andExpect(jsonPath("$.published").value(true));
        return id;
    }

    private ResultActions answer(String token, String attemptId, String questionId, List<String> values)
            throws Exception {
        return putBody("/api/v1/student/attempts/" + attemptId + "/answers/" + questionId, token,
                Map.of("values", values, "flagged", false));
    }

    @Test
    void aStudentTakesATestAndItIsScoredMarkedAndReviewed() throws Exception {
        String id = publishedTest("Mock one", 1, departmentId("CSE"));
        String token = student("s1@college.edu", "21CS101");

        getAs("/api/v1/student/assessments", token).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").value("Mock one")).andExpect(jsonPath("$[0].status").value("available"))
                .andExpect(jsonPath("$[0].questionCount").value(4));

        ResultActions started = postBody("/api/v1/student/assessments/" + id + "/attempts", token, Map.of())
                .andExpect(status().isCreated()).andExpect(jsonPath("$.questions.length()").value(4))
                .andExpect(jsonPath("$.status").value("in_progress"));
        String raw = started.andReturn().getResponse().getContentAsString();
        // the player is never given an answer key
        assertThat(raw).doesNotContain("\"correct\"").doesNotContain("explanation").doesNotContain("acceptedAnswers")
                .doesNotContain("numericAnswer");
        String attemptId = JsonPath.read(raw, "$.attemptId");

        answer(token, attemptId, q1, List.of("Right one")).andExpect(status().isNoContent());
        answer(token, attemptId, q2, List.of("Gamma", "Alpha")).andExpect(status().isNoContent());
        answer(token, attemptId, q3, List.of("10.4")).andExpect(status().isNoContent());
        answer(token, attemptId, q4, List.of("a stack")).andExpect(status().isNoContent());

        // a refresh, or a second tab, gets the same attempt back with the saved answers
        postBody("/api/v1/student/assessments/" + id + "/attempts", token, Map.of())
                .andExpect(jsonPath("$.attemptId").value(attemptId)).andExpect(jsonPath("$.answers.length()").value(4));
        getAs("/api/v1/student/attempts/" + attemptId, token).andExpect(jsonPath("$.answers.length()").value(4));
        getAs("/api/v1/student/assessments", token).andExpect(jsonPath("$[0].status").value("in_progress"));

        // the result is not available before the test is submitted
        getAs("/api/v1/student/attempts/" + attemptId + "/result", token).andExpect(status().isConflict());

        postBody("/api/v1/student/attempts/" + attemptId + "/submit", token, Map.of()).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("submitted")).andExpect(jsonPath("$.score").value(5.0))
                .andExpect(jsonPath("$.maxScore").value(8.0)).andExpect(jsonPath("$.pendingCount").value(1));
        // submitting twice changes nothing
        postBody("/api/v1/student/attempts/" + attemptId + "/submit", token, Map.of()).andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(5.0));
        // and nothing more can be saved
        answer(token, attemptId, q1, List.of("Wrong one")).andExpect(status().isConflict());

        getAs("/api/v1/student/attempts/" + attemptId + "/result", token).andExpect(status().isOk())
                .andExpect(jsonPath("$.assessmentTitle").value("Mock one")).andExpect(jsonPath("$.score").value(5.0))
                .andExpect(jsonPath("$.pendingCount").value(1)).andExpect(jsonPath("$.accuracyPercent").value(100))
                .andExpect(jsonPath("$.topics.length()").value(2))
                .andExpect(jsonPath("$.answers[0].correct").value(true))
                .andExpect(jsonPath("$.answers[0].correctAnswer").value("Right one"))
                .andExpect(jsonPath("$.answers[0].explanation").isNotEmpty())
                .andExpect(jsonPath("$.answers[1].yourAnswer").value("Gamma; Alpha"))
                .andExpect(jsonPath("$.answers[3].correct").doesNotExist())
                .andExpect(jsonPath("$.answers[3].awarded").doesNotExist());
        // the attempt was the only one allowed
        postBody("/api/v1/student/assessments/" + id + "/attempts", token, Map.of()).andExpect(status().isConflict());
        getAs("/api/v1/student/assessments", token).andExpect(jsonPath("$[0].status").value("completed"))
                .andExpect(jsonPath("$[0].attemptId").value(attemptId));

        // the teacher sees the short answer and marks it
        getAs("/api/v1/faculty/assessments/" + id + "/pending-marking", faculty).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].response[0]").value("a stack"))
                .andExpect(jsonPath("$[0].studentName").value("Test Student"));
        putBody("/api/v1/faculty/attempts/" + attemptId + "/answers/" + q4 + "/marks", faculty,
                Map.of("awarded", "4")).andExpect(status().isBadRequest());
        putBody("/api/v1/faculty/attempts/" + attemptId + "/answers/" + q4 + "/marks", faculty,
                Map.of("awarded", "2")).andExpect(status().isNoContent());
        putBody("/api/v1/faculty/attempts/" + attemptId + "/answers/" + q1 + "/marks", faculty,
                Map.of("awarded", "1")).andExpect(status().isConflict());

        getAs("/api/v1/student/attempts/" + attemptId + "/result", token).andExpect(jsonPath("$.score").value(7.0))
                .andExpect(jsonPath("$.pendingCount").value(0)).andExpect(jsonPath("$.answers[3].awarded").value(2.0))
                .andExpect(jsonPath("$.answers[3].correct").value(false));
        getAs("/api/v1/faculty/assessments/" + id + "/attempts", faculty).andExpect(jsonPath("$[0].score").value(7.0))
                .andExpect(jsonPath("$[0].rollNo").value("21CS101"));

        // progress per topic: topic one 4 of 4, topic two 3 of 4
        getAs("/api/v1/student/progress/topics", token).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].topic").value("Topic two")).andExpect(jsonPath("$[0].latestPercent").value(75))
                .andExpect(jsonPath("$[1].topic").value("Topic one")).andExpect(jsonPath("$[1].latestPercent").value(100))
                .andExpect(jsonPath("$[0].history.length()").value(1));
        getAs("/api/v1/student/scores?limit=5", token).andExpect(jsonPath("$[0].percent").value(88))
                .andExpect(jsonPath("$[0].assessmentTitle").value("Mock one"));
    }

    @Test
    void timeIsUpOnTheServerAndTheAttemptIsScoredWhatWasSaved() throws Exception {
        String id = publishedTest("Timed", 1, null);
        String token = student("s2@college.edu", "21CS102");
        String attemptId = JsonPath.read(postBody("/api/v1/student/assessments/" + id + "/attempts", token, Map.of())
                .andReturn().getResponse().getContentAsString(), "$.attemptId");
        answer(token, attemptId, q1, List.of("Right one")).andExpect(status().isNoContent());

        // the clock runs out (the student closed the tab, so nobody submits)
        jdbc.update("update attempt set started_at = now() - interval '31 minutes', "
                + "deadline_at = now() - interval '2 seconds' where id = ?::uuid", attemptId);
        // two seconds over, still inside the five-second grace period, so a last save is accepted
        answer(token, attemptId, q3, List.of("10")).andExpect(status().isNoContent());

        jdbc.update("update attempt set started_at = now() - interval '40 minutes', "
                + "deadline_at = now() - interval '10 minutes' where id = ?::uuid", attemptId);
        answer(token, attemptId, q2, List.of("Alpha", "Gamma")).andExpect(status().isConflict());

        getAs("/api/v1/student/attempts/" + attemptId, token).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("auto_submitted"));
        getAs("/api/v1/student/attempts/" + attemptId + "/result", token).andExpect(jsonPath("$.score").value(3.0))
                .andExpect(jsonPath("$.autoSubmitted").value(true))
                // time spent is the time given, not the time until somebody looked
                .andExpect(jsonPath("$.timeSpentSeconds").value(30 * 60));
    }

    @Test
    void theSweeperSubmitsAttemptsNobodyOpenedAgain() throws Exception {
        String id = publishedTest("Swept", 1, null);
        String token = student("s3@college.edu", "21CS103");
        String attemptId = JsonPath.read(postBody("/api/v1/student/assessments/" + id + "/attempts", token, Map.of())
                .andReturn().getResponse().getContentAsString(), "$.attemptId");
        answer(token, attemptId, q1, List.of("Right one")).andExpect(status().isNoContent());
        jdbc.update("update attempt set deadline_at = now() - interval '10 minutes' where id = ?::uuid", attemptId);

        assertThat(sweeper().sweepExpired()).isEqualTo(1);
        assertThat(jdbc.queryForObject("select status from attempt where id = ?::uuid", String.class, attemptId))
                .isEqualTo("auto_submitted");
        assertThat(jdbc.queryForObject("select score from attempt where id = ?::uuid", java.math.BigDecimal.class,
                attemptId)).isEqualByComparingTo("2");
        assertThat(sweeper().sweepExpired()).isZero();
    }

    @org.springframework.beans.factory.annotation.Autowired AttemptService attemptService;

    private AttemptService sweeper() {
        return attemptService;
    }

    @Test
    void theWindowDepartmentAndPublishingDecideWhoCanStart() throws Exception {
        q1 = createQuestion(faculty, singleChoice("Topic one", "2"));
        String upcoming = id(postBody("/api/v1/faculty/assessments", faculty, assessmentBody("Later", hoursFromNow(2),
                hoursFromNow(5), 30, "2", 1, null, List.of(pick(q1, "2")))).andExpect(status().isCreated()));
        String closed = id(postBody("/api/v1/faculty/assessments", faculty, assessmentBody("Earlier", hoursFromNow(-5),
                hoursFromNow(-2), 30, "2", 1, null, List.of(pick(q1, "2")))).andExpect(status().isCreated()));
        String ece = id(postBody("/api/v1/faculty/assessments", faculty, assessmentBody("For ECE", hoursFromNow(-1),
                hoursFromNow(5), 30, "2", 1, departmentId("ECE"), List.of(pick(q1, "2")))).andExpect(status().isCreated()));
        String draft = id(postBody("/api/v1/faculty/assessments", faculty, assessmentBody("Draft", hoursFromNow(-1),
                hoursFromNow(5), 30, "2", 1, null, List.of(pick(q1, "2")))).andExpect(status().isCreated()));
        for (String toPublish : List.of(upcoming, closed, ece)) {
            postBody("/api/v1/faculty/assessments/" + toPublish + "/publish", faculty, Map.of()).andExpect(status().isOk());
        }
        String token = student("s4@college.edu", "21CS104");

        // a draft and another department's test are not there at all
        getAs("/api/v1/student/assessments", token).andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[?(@.title == 'Later')].status").value("upcoming"))
                .andExpect(jsonPath("$[?(@.title == 'Earlier')].status").value("closed"));
        getAs("/api/v1/student/assessments/" + draft, token).andExpect(status().isNotFound());
        getAs("/api/v1/student/assessments/" + ece, token).andExpect(status().isNotFound());
        postBody("/api/v1/student/assessments/" + draft + "/attempts", token, Map.of()).andExpect(status().isNotFound());
        postBody("/api/v1/student/assessments/" + ece + "/attempts", token, Map.of()).andExpect(status().isNotFound());
        postBody("/api/v1/student/assessments/" + upcoming + "/attempts", token, Map.of()).andExpect(status().isConflict());
        postBody("/api/v1/student/assessments/" + closed + "/attempts", token, Map.of()).andExpect(status().isConflict());
    }

    @Test
    void moreAttemptsAreAllowedOnlyWhenTheTestSaysSo() throws Exception {
        String id = publishedTest("Twice", 2, null);
        String token = student("s5@college.edu", "21CS105");
        for (int round = 1; round <= 2; round++) {
            String attemptId = JsonPath.read(postBody("/api/v1/student/assessments/" + id + "/attempts", token, Map.of())
                    .andExpect(jsonPath("$.attemptNo").value(round)).andReturn().getResponse().getContentAsString(),
                    "$.attemptId");
            postBody("/api/v1/student/attempts/" + attemptId + "/submit", token, Map.of()).andExpect(status().isOk());
        }
        postBody("/api/v1/student/assessments/" + id + "/attempts", token, Map.of()).andExpect(status().isConflict());
        // an empty attempt scores zero, and the three auto-marked questions are not "pending"
        getAs("/api/v1/student/scores", token).andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].percent").value(0));
    }

    @Test
    void attemptsBelongToTheirStudentAndTestsToTheirTeacher() throws Exception {
        String id = publishedTest("Private", 1, null);
        String mine = student("s6@college.edu", "21CS106");
        String theirs = student("s7@college.edu", "21CS107");
        String attemptId = JsonPath.read(postBody("/api/v1/student/assessments/" + id + "/attempts", mine, Map.of())
                .andReturn().getResponse().getContentAsString(), "$.attemptId");

        getAs("/api/v1/student/attempts/" + attemptId, theirs).andExpect(status().isNotFound());
        answer(theirs, attemptId, q1, List.of("Right one")).andExpect(status().isNotFound());
        postBody("/api/v1/student/attempts/" + attemptId + "/submit", theirs, Map.of()).andExpect(status().isNotFound());
        getAs("/api/v1/student/attempts/" + attemptId + "/result", theirs).andExpect(status().isNotFound());

        getAs("/api/v1/faculty/assessments/" + id, otherFaculty).andExpect(status().isNotFound());
        getAs("/api/v1/faculty/assessments/" + id + "/attempts", otherFaculty).andExpect(status().isNotFound());
        putBody("/api/v1/faculty/assessments/" + id, otherFaculty, assessmentBody("Mine now", hoursFromNow(1),
                hoursFromNow(2), 30, "2", 1, null, List.of(pick(q1, "2")))).andExpect(status().isNotFound());
        postBody("/api/v1/faculty/assessments/" + id + "/publish", otherFaculty, Map.of()).andExpect(status().isNotFound());
        getAs("/api/v1/faculty/assessments", otherFaculty).andExpect(jsonPath("$.length()").value(0));
        // students cannot use the teacher's endpoints, nor teachers the student's
        getAs("/api/v1/faculty/assessments", mine).andExpect(status().isForbidden());
        getAs("/api/v1/student/assessments", faculty).andExpect(status().isForbidden());
        // a question from another test cannot be answered here
        answer(mine, attemptId, UUID.randomUUID().toString(), List.of("x")).andExpect(status().isNotFound());
    }

    @Test
    void aTestAndItsQuestionsAreFrozenOnceAStudentHasAttemptedIt() throws Exception {
        String id = publishedTest("Frozen", 1, null);
        String token = student("s8@college.edu", "21CS108");
        postBody("/api/v1/student/assessments/" + id + "/attempts", token, Map.of()).andExpect(status().isCreated());

        putBody("/api/v1/faculty/assessments/" + id, faculty, assessmentBody("Changed", hoursFromNow(1), hoursFromNow(2),
                30, "2", 1, null, List.of(pick(q1, "2")))).andExpect(status().isConflict());
        postBody("/api/v1/faculty/assessments/" + id + "/unpublish", faculty, Map.of()).andExpect(status().isConflict());
        mvc.perform(as(delete("/api/v1/faculty/assessments/" + id), faculty)).andExpect(status().isConflict());
        putBody("/api/v1/faculty/questions/" + q1, faculty, singleChoice("Topic one", "5")).andExpect(status().isConflict());
        // a question in a test can be put away but not deleted
        mvc.perform(as(delete("/api/v1/faculty/questions/" + q1), faculty)).andExpect(status().isConflict());
        mvc.perform(as(post("/api/v1/faculty/questions/" + q1 + "/retire"), faculty)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("retired"));
    }

    @Test
    void publishingChecksTheTestAndNothingIsPublishedByAccident() throws Exception {
        q1 = createQuestion(faculty, singleChoice("Topic one", "2"));
        // the total must add up to the picked questions
        postBody("/api/v1/faculty/assessments", faculty, assessmentBody("Bad total", hoursFromNow(1), hoursFromNow(2), 30,
                "5", 1, null, List.of(pick(q1, "2")))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.totalMarks").exists());
        // a window that closes before it opens
        postBody("/api/v1/faculty/assessments", faculty, assessmentBody("Bad window", hoursFromNow(3), hoursFromNow(2), 30,
                "2", 1, null, List.of(pick(q1, "2")))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.endsAt").exists());
        // a question outside the sections
        Map<String, Object> outside = assessmentBody("Bad section", hoursFromNow(1), hoursFromNow(2), 30, "2", 1, null,
                List.of(Map.of("questionId", q1, "sectionId", "nope", "marks", "2")));
        postBody("/api/v1/faculty/assessments", faculty, outside).andExpect(status().isBadRequest());
        // a test with no questions can be saved as a draft but not published
        String empty = id(postBody("/api/v1/faculty/assessments", faculty, assessmentBody("Empty", hoursFromNow(1),
                hoursFromNow(2), 30, "10", 1, null, List.of())).andExpect(status().isCreated()));
        postBody("/api/v1/faculty/assessments/" + empty + "/publish", faculty, Map.of()).andExpect(status().isBadRequest());
        // a question that is not approved cannot be in a published test
        Map<String, Object> draftQuestion = new HashMap<>(singleChoice("Topic one", "2"));
        draftQuestion.put("status", "draft");
        String draftId = createQuestion(faculty, draftQuestion);
        String withDraft = id(postBody("/api/v1/faculty/assessments", faculty, assessmentBody("Uses a draft",
                hoursFromNow(1), hoursFromNow(2), 30, "2", 1, null, List.of(pick(draftId, "2"))))
                .andExpect(status().isCreated()));
        postBody("/api/v1/faculty/assessments/" + withDraft + "/publish", faculty, Map.of()).andExpect(status().isBadRequest());
        // coding questions wait for the coding phase
        Map<String, Object> coding = new HashMap<>(singleChoice("Topic one", "2"));
        coding.put("type", "coding");
        coding.put("options", null);
        coding.put("testCases", List.of(Map.of("input", "1", "expected", "1")));
        String codingId = createQuestion(faculty, coding);
        String withCoding = id(postBody("/api/v1/faculty/assessments", faculty, assessmentBody("Uses coding",
                hoursFromNow(1), hoursFromNow(2), 30, "2", 1, null, List.of(pick(codingId, "2"))))
                .andExpect(status().isCreated()));
        postBody("/api/v1/faculty/assessments/" + withCoding + "/publish", faculty, Map.of()).andExpect(status().isBadRequest());
    }

    @Test
    void theResultAndProgressNeedTheirOwnFlagAndTheTestsNeedTheirs() throws Exception {
        String id = publishedTest("Flags", 1, null);
        String token = student("s9@college.edu", "21CS109");
        String attemptId = JsonPath.read(postBody("/api/v1/student/assessments/" + id + "/attempts", token, Map.of())
                .andReturn().getResponse().getContentAsString(), "$.attemptId");
        postBody("/api/v1/student/attempts/" + attemptId + "/submit", token, Map.of()).andExpect(status().isOk());

        jdbc.update("UPDATE feature_flag SET enabled = false WHERE key = 'assessments.results'");
        getAs("/api/v1/student/attempts/" + attemptId + "/result", token).andExpect(status().isNotFound());
        getAs("/api/v1/student/progress/topics", token).andExpect(status().isNotFound());
        getAs("/api/v1/student/scores", token).andExpect(status().isNotFound());
        getAs("/api/v1/student/assessments", token).andExpect(status().isOk());

        jdbc.update("UPDATE feature_flag SET enabled = false WHERE key = 'assessments.mock_tests'");
        getAs("/api/v1/student/assessments", token).andExpect(status().isNotFound());
        getAs("/api/v1/faculty/assessments", faculty).andExpect(status().isNotFound());
    }
}
