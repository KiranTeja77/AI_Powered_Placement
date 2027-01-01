package com.placewise.api.assessment;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** A coding question in a mock test is marked from what the student submitted on its practice problem. */
class CodingInTestIntegrationTest extends AssessmentTestBase {

    private String problemId() {
        return jdbc.queryForObject("SELECT id::text FROM coding_problem WHERE seed_key = 'sum-of-evens'", String.class);
    }

    private Map<String, Object> codingQuestion(String marks, String problem) {
        Map<String, Object> body = new HashMap<>();
        body.put("type", "coding");
        body.put("text", "Solve the practice problem and submit your solution.");
        body.put("topic", "Arrays");
        body.put("difficulty", "easy");
        body.put("marks", marks);
        body.put("explanation", "Read the numbers, keep the even ones and add them up.");
        body.put("problemId", problem);
        return body;
    }

    @Test
    void aCodingQuestionCanPointAtAProblemOnlyWhileTheFeatureIsOn() throws Exception {
        postBody("/api/v1/faculty/questions", faculty, codingQuestion("10", problemId()))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors.problemId").exists());
        jdbc.update("UPDATE feature_flag SET enabled = true WHERE key IN ('coding.practice', 'coding.in_assessments')");
        postBody("/api/v1/faculty/questions", faculty, codingQuestion("10", problemId()))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.problemId").value(problemId()))
                .andExpect(jsonPath("$.problemTitle").isNotEmpty());
        postBody("/api/v1/faculty/questions", faculty, codingQuestion("10", UUID.randomUUID().toString()))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors.problemId").exists());
    }

    @Test
    void aTestWithACodingQuestionCannotBePublishedWhileTheFeatureIsOff() throws Exception {
        jdbc.update("UPDATE feature_flag SET enabled = true WHERE key IN ('coding.practice', 'coding.in_assessments')");
        String q = createQuestion(faculty, codingQuestion("10", problemId()));
        String id = id(postBody("/api/v1/faculty/assessments", faculty, assessmentBody("Coding round",
                hoursFromNow(-1), hoursFromNow(24), 30, "10", 1, null, List.of(pick(q, "10"))))
                .andExpect(status().isCreated()));
        jdbc.update("UPDATE feature_flag SET enabled = false WHERE key = 'coding.in_assessments'");
        postBody("/api/v1/faculty/assessments/" + id + "/publish", faculty, Map.of())
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors.questions").exists());
    }

    @Test
    void theBestSubmissionMadeDuringTheAttemptGivesMarksInProportion() throws Exception {
        jdbc.update("UPDATE feature_flag SET enabled = true WHERE key IN ('coding.practice', 'coding.in_assessments')");
        String q = createQuestion(faculty, codingQuestion("10", problemId()));
        String id = id(postBody("/api/v1/faculty/assessments", faculty, assessmentBody("Coding round",
                hoursFromNow(-1), hoursFromNow(24), 30, "10", 1, null, List.of(pick(q, "10"))))
                .andExpect(status().isCreated()));
        postBody("/api/v1/faculty/assessments/" + id + "/publish", faculty, Map.of()).andExpect(status().isOk());

        String token = student("coder@college.edu", "21CS010");
        UUID studentId = jdbc.queryForObject("SELECT id FROM app_user WHERE email = 'coder@college.edu'", UUID.class);
        // an older submission, from before the attempt, must not count
        jdbc.update("""
                INSERT INTO coding_submission (student_id, problem_id, language, code, verdict, passed, total,
                    runtime_ms, results, created_at)
                VALUES (?, ?::uuid, 'python', 'x', 'accepted', 11, 11, 5, '[]'::jsonb, now() - interval '2 days')
                """, studentId, problemId());
        // the test player is told which practice problem the question means
        String attempt = field(postBody("/api/v1/student/assessments/" + id + "/attempts", token, Map.of())
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.questions[0].problemId").value(problemId()))
                .andExpect(jsonPath("$.questions[0].problemTitle").isNotEmpty()), "$.attemptId");
        for (int passed : new int[] {2, 6}) {
            jdbc.update("""
                    INSERT INTO coding_submission (student_id, problem_id, language, code, verdict, passed, total,
                        runtime_ms, results)
                    VALUES (?, ?::uuid, 'python', 'x', 'wrong_answer', ?, 8, 5, '[]'::jsonb)
                    """, studentId, problemId(), passed);
        }
        postBody("/api/v1/student/attempts/" + attempt + "/submit", token, Map.of()).andExpect(status().isOk());
        getAs("/api/v1/student/attempts/" + attempt + "/result", token).andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(7.5)).andExpect(jsonPath("$.pendingCount").value(0))
                .andExpect(jsonPath("$.answers[0].correct").value(false));
    }

    @Test
    void nothingSubmittedScoresZeroInsteadOfWaitingForATeacher() throws Exception {
        jdbc.update("UPDATE feature_flag SET enabled = true WHERE key IN ('coding.practice', 'coding.in_assessments')");
        String q = createQuestion(faculty, codingQuestion("10", problemId()));
        String id = id(postBody("/api/v1/faculty/assessments", faculty, assessmentBody("Coding round",
                hoursFromNow(-1), hoursFromNow(24), 30, "10", 1, null, List.of(pick(q, "10"))))
                .andExpect(status().isCreated()));
        postBody("/api/v1/faculty/assessments/" + id + "/publish", faculty, Map.of()).andExpect(status().isOk());
        String token = student("coder@college.edu", "21CS010");
        String attempt = field(postBody("/api/v1/student/assessments/" + id + "/attempts", token, Map.of())
                .andExpect(status().isCreated()), "$.attemptId");
        postBody("/api/v1/student/attempts/" + attempt + "/submit", token, Map.of()).andExpect(status().isOk());
        getAs("/api/v1/student/attempts/" + attempt + "/result", token).andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(0.0)).andExpect(jsonPath("$.pendingCount").value(0));
    }
}
