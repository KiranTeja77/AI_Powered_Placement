package com.placewise.api.assessment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/** Consent, events, warnings, the session lock, exemptions and the teacher's report. */
class ProctoringIntegrationTest extends AssessmentTestBase {

    private String token;
    private String studentId;

    @BeforeEach
    void setUp() throws Exception {
        jdbc.update("UPDATE feature_flag SET enabled = true WHERE key IN "
                + "('proctoring.monitoring', 'proctoring.review', 'proctoring.camera_check')");
        token = student("proctored@college.edu", "21CS101");
        studentId = jdbc.queryForObject("SELECT id::text FROM app_user WHERE email = 'proctored@college.edu'",
                String.class);
    }

    private static Map<String, Object> settings(String level, int limit, boolean autoSubmit, boolean fallback) {
        return Map.of("level", level, "warningThreshold", limit, "autoSubmit", autoSubmit, "allowBasicFallback",
                fallback, "fullScreenRequired", false, "tabSwitchLogging", false, "cameraRequired", false,
                "microphoneRequired", false);
    }

    private String publishedTest(Map<String, Object> proctoring) throws Exception {
        String q = createQuestion(faculty, singleChoice("Proctoring", "2"));
        Map<String, Object> body = assessmentBody("Proctored test", hoursFromNow(-1), hoursFromNow(24), 30, "2", 1,
                null, List.of(pick(q, "2")));
        body.put("proctoring", proctoring);
        String id = id(postBody("/api/v1/faculty/assessments", faculty, body).andExpect(status().isCreated()));
        postBody("/api/v1/faculty/assessments/" + id + "/publish", faculty, Map.of()).andExpect(status().isOk());
        return id;
    }

    private String start(String assessment, Map<String, Object> body) throws Exception {
        return field(postBody("/api/v1/student/assessments/" + assessment + "/attempts", token, body)
                .andExpect(status().isCreated()), "$.attemptId");
    }


    private org.springframework.test.web.servlet.ResultActions send(String attempt, String type, UUID session)
            throws Exception {
        var request = org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .post("/api/v1/student/attempts/" + attempt + "/events");
        if (session != null) {
            request.header("X-Session-Id", session.toString());
        }
        return mvc.perform(as(request, token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"type\":\"" + type + "\",\"questionNo\":1}"));
    }

    /** Moves the events back in time so the one-second gap between identical events has passed. */
    private void ageEvents() {
        jdbc.update("UPDATE attempt_event SET occurred_at = occurred_at - interval '1 minute'");
    }

    @Test
    void aProctoredTestCannotBeStartedWithoutConsent() throws Exception {
        String test = publishedTest(settings("basic", 3, false, false));
        postBody("/api/v1/student/assessments/" + test + "/attempts", token, Map.of())
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("consent_required"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM attempt", Integer.class)).isZero();

        postBody("/api/v1/student/assessments/" + test + "/attempts", token, Map.of("consent", true))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.proctoring.level").value("basic"))
                .andExpect(jsonPath("$.proctoring.warningLimit").value(3))
                .andExpect(jsonPath("$.proctoring.warnings").value(0));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM attempt_event WHERE type = 'consent_given'",
                Integer.class)).isEqualTo(1);
    }

    @Test
    void aTestIsNotProctoredWhileTheFeatureIsOff() throws Exception {
        String test = publishedTest(settings("strict", 3, true, false));
        jdbc.update("UPDATE feature_flag SET enabled = false WHERE key = 'proctoring.monitoring'");
        String attempt = start(test, Map.of());
        assertThat(jdbc.queryForObject("SELECT proctoring_level FROM attempt", String.class)).isEqualTo("off");
        send(attempt, "tab_hidden", null).andExpect(status().isNotFound());
    }

    @Test
    void aStrictTestTurnsBasicWhenTheCameraFeatureIsOff() throws Exception {
        String test = publishedTest(settings("strict", 3, true, false));
        jdbc.update("UPDATE feature_flag SET enabled = false WHERE key = 'proctoring.camera_check'");
        start(test, Map.of("consent", true));
        assertThat(jdbc.queryForObject("SELECT proctoring_level FROM attempt", String.class)).isEqualTo("basic");
    }

    @Test
    void eachCountedEventIsAWarningAndTheLimitAutoSubmits() throws Exception {
        String test = publishedTest(settings("basic", 2, true, false));
        String attempt = start(test, Map.of("consent", true));
        send(attempt, "copy_attempt", null).andExpect(status().isOk()).andExpect(jsonPath("$.counted").value(true))
                .andExpect(jsonPath("$.warnings").value(1)).andExpect(jsonPath("$.autoSubmitted").value(false));
        ageEvents();
        send(attempt, "tab_visible", null).andExpect(status().isOk()).andExpect(jsonPath("$.counted").value(false))
                .andExpect(jsonPath("$.warnings").value(1));
        send(attempt, "paste_attempt", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.warnings").value(2)).andExpect(jsonPath("$.autoSubmitted").value(true))
                .andExpect(jsonPath("$.status").value("auto_submitted"));
        assertThat(jdbc.queryForObject("SELECT auto_reason FROM attempt", String.class)).isEqualTo("warnings");

        // closed: nothing more is accepted, and the student can read their own events
        send(attempt, "copy_attempt", null).andExpect(status().isConflict());
        getAs("/api/v1/student/attempts/" + attempt + "/events", token).andExpect(status().isOk())
                .andExpect(jsonPath("$.warnings").value(2)).andExpect(jsonPath("$.autoSubmitted").value(true))
                .andExpect(jsonPath("$.events.length()").value(4));
    }

    @Test
    void withoutAutoSubmitTheTestGoesOnPastTheLimit() throws Exception {
        String test = publishedTest(settings("basic", 1, false, false));
        String attempt = start(test, Map.of("consent", true));
        send(attempt, "copy_attempt", null).andExpect(jsonPath("$.warnings").value(1))
                .andExpect(jsonPath("$.autoSubmitted").value(false));
        ageEvents();
        send(attempt, "paste_attempt", null).andExpect(jsonPath("$.warnings").value(2))
                .andExpect(jsonPath("$.status").value("in_progress"));
    }

    @Test
    void aBlurFollowedByATabSwitchIsOneWarningAndARepeatWithinASecondIsIgnored() throws Exception {
        String test = publishedTest(settings("basic", 5, false, false));
        String attempt = start(test, Map.of("consent", true));
        send(attempt, "window_blur", null).andExpect(jsonPath("$.counted").value(true));
        send(attempt, "tab_hidden", null).andExpect(jsonPath("$.counted").value(false))
                .andExpect(jsonPath("$.warnings").value(1));
        send(attempt, "window_blur", null).andExpect(jsonPath("$.counted").value(false))
                .andExpect(jsonPath("$.warnings").value(1));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM attempt_event WHERE type = 'window_blur'",
                Integer.class)).isEqualTo(1);
    }

    @Test
    void cameraEventsBelongToStrictTestsAndUnknownTypesAreRefused() throws Exception {
        String basic = publishedTest(settings("basic", 3, false, false));
        String attempt = start(basic, Map.of("consent", true));
        send(attempt, "no_face", null).andExpect(status().isBadRequest());
        send(attempt, "second_session", null).andExpect(status().isBadRequest());
        send(attempt, "typed_something", null).andExpect(status().isBadRequest());
    }

    @Test
    void aDeniedCameraStopsAStrictTestUnlessABasicFallbackIsAllowed() throws Exception {
        String strict = publishedTest(settings("strict", 3, false, false));
        postBody("/api/v1/student/assessments/" + strict + "/attempts", token,
                Map.of("consent", true, "camera", "denied")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("camera_required"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM attempt", Integer.class)).isZero();

        jdbc.update("UPDATE assessment SET proctoring = jsonb_set(proctoring, '{allowBasicFallback}', 'true')");
        postBody("/api/v1/student/assessments/" + strict + "/attempts", token,
                Map.of("consent", true, "camera", "denied")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.proctoring.level").value("basic"))
                .andExpect(jsonPath("$.proctoring.cameraFallback").value(true));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM attempt_event WHERE type = 'camera_denied'",
                Integer.class)).isEqualTo(1);
    }

    @Test
    void aSecondTabPausesTheFirstAndLogsAnEvent() throws Exception {
        String test = publishedTest(settings("off", 3, false, false));
        String attempt = start(test, Map.of());
        String question = jdbc.queryForObject("SELECT question_id::text FROM assessment_question", String.class);
        UUID first = UUID.randomUUID();
        UUID second = UUID.randomUUID();
        String answers = "/api/v1/student/attempts/" + attempt + "/answers/" + question;

        putBody("/api/v1/student/attempts/" + attempt + "/session", token, Map.of("sessionId", first))
                .andExpect(status().isOk()).andExpect(jsonPath("$.active").value(true));
        mvc.perform(as(put(answers), token).header("X-Session-Id", first.toString())
                .contentType(MediaType.APPLICATION_JSON).content("{\"values\":[\"Right one\"],\"flagged\":false}"))
                .andExpect(status().isNoContent());

        putBody("/api/v1/student/attempts/" + attempt + "/session", token, Map.of("sessionId", second))
                .andExpect(status().isOk()).andExpect(jsonPath("$.active").value(true));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM attempt_event WHERE type = 'second_session'",
                Integer.class)).isEqualTo(1);

        mvc.perform(as(put(answers), token).header("X-Session-Id", first.toString())
                .contentType(MediaType.APPLICATION_JSON).content("{\"values\":[\"Wrong one\"],\"flagged\":false}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("session_replaced"));
        mvc.perform(as(put(answers), token).header("X-Session-Id", second.toString())
                .contentType(MediaType.APPLICATION_JSON).content("{\"values\":[\"Wrong one\"],\"flagged\":false}"))
                .andExpect(status().isNoContent());

        postBody("/api/v1/student/attempts/" + attempt + "/heartbeat", token, Map.of("sessionId", first))
                .andExpect(status().isOk()).andExpect(jsonPath("$.active").value(false));
        postBody("/api/v1/student/attempts/" + attempt + "/heartbeat", token, Map.of("sessionId", second))
                .andExpect(status().isOk()).andExpect(jsonPath("$.active").value(true));

        // a reload in the same tab keeps its id, so it is not a second session
        putBody("/api/v1/student/attempts/" + attempt + "/session", token, Map.of("sessionId", second))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM attempt_event WHERE type = 'second_session'",
                Integer.class)).isEqualTo(1);
    }

    @Test
    void aPausedTabCannotReportEvents() throws Exception {
        String test = publishedTest(settings("basic", 3, false, false));
        String attempt = start(test, Map.of("consent", true));
        UUID first = UUID.randomUUID();
        UUID second = UUID.randomUUID();
        putBody("/api/v1/student/attempts/" + attempt + "/session", token, Map.of("sessionId", first));
        putBody("/api/v1/student/attempts/" + attempt + "/session", token, Map.of("sessionId", second));
        send(attempt, "copy_attempt", first).andExpect(status().isConflict());
        send(attempt, "copy_attempt", second).andExpect(status().isOk());
    }

    @Test
    void anExemptionGivesExtraTimeAndNoCameraAndMarksTheAttempt() throws Exception {
        String test = publishedTest(settings("strict", 3, false, false));
        Map<String, Object> exemption = Map.of("studentEmail", "Proctored@College.edu", "extraMinutes", 15,
                "noCamera", true, "note", "Needs more time to read");
        putBody("/api/v1/faculty/assessments/" + test + "/exemptions", otherFaculty, exemption)
                .andExpect(status().isNotFound());
        putBody("/api/v1/faculty/assessments/" + test + "/exemptions", faculty, exemption)
                .andExpect(status().isOk()).andExpect(jsonPath("$.extraMinutes").value(15))
                .andExpect(jsonPath("$.noCamera").value(true));
        putBody("/api/v1/faculty/assessments/" + test + "/exemptions", faculty,
                Map.of("studentEmail", "nobody@college.edu", "extraMinutes", 5, "noCamera", false))
                .andExpect(status().isBadRequest());
        putBody("/api/v1/faculty/assessments/" + test + "/exemptions", faculty,
                Map.of("studentEmail", "proctored@college.edu", "extraMinutes", 0, "noCamera", false))
                .andExpect(status().isBadRequest());

        start(test, Map.of("consent", true));
        Map<String, Object> row = jdbc.queryForMap("SELECT proctoring_level, exempt, extra_minutes, "
                + "EXTRACT(EPOCH FROM (deadline_at - started_at))::int AS seconds FROM attempt");
        assertThat(row.get("proctoring_level")).isEqualTo("basic");
        assertThat(row.get("exempt")).isEqualTo(true);
        assertThat(row.get("seconds")).isEqualTo((30 + 15) * 60);

        getAs("/api/v1/faculty/assessments/" + test + "/exemptions", faculty).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].studentEmail").value("proctored@college.edu"));
        mvc.perform(as(delete("/api/v1/faculty/assessments/" + test + "/exemptions/" + studentId), faculty))
                .andExpect(status().isNoContent());
        getAs("/api/v1/faculty/assessments/" + test + "/exemptions", faculty).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void anExemptionAddedDuringAnOpenAttemptMovesItsDeadline() throws Exception {
        String test = publishedTest(settings("basic", 3, false, false));
        start(test, Map.of("consent", true));
        Timestamp before = jdbc.queryForObject("SELECT deadline_at FROM attempt", Timestamp.class);
        putBody("/api/v1/faculty/assessments/" + test + "/exemptions", faculty,
                Map.of("studentEmail", "proctored@college.edu", "extraMinutes", 10, "noCamera", false))
                .andExpect(status().isOk());
        Timestamp after = jdbc.queryForObject("SELECT deadline_at FROM attempt", Timestamp.class);
        assertThat(after.getTime() - before.getTime()).isEqualTo(10 * 60_000L);
    }

    @Test
    void theTeacherSeesAttemptsEventsAndRecordsAReview() throws Exception {
        String test = publishedTest(settings("basic", 5, false, false));
        String attempt = start(test, Map.of("consent", true));
        send(attempt, "tab_hidden", null).andExpect(status().isOk());
        ageEvents();
        send(attempt, "copy_attempt", null).andExpect(status().isOk());

        getAs("/api/v1/faculty/proctoring/attempts", faculty).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].warnings").value(2))
                .andExpect(jsonPath("$[0].eventCount").value(2)).andExpect(jsonPath("$[0].outcome").doesNotExist())
                .andExpect(jsonPath("$[0].studentName").exists()).andExpect(jsonPath("$[0].rollNo").value("21CS101"));
        getAs("/api/v1/faculty/proctoring/attempts?assessmentId=" + UUID.randomUUID(), faculty)
                .andExpect(jsonPath("$.length()").value(0));
        getAs("/api/v1/faculty/proctoring/attempts/" + attempt, faculty).andExpect(status().isOk())
                // the timeline keeps the consent; the counts do not
                .andExpect(jsonPath("$.events.length()").value(3))
                .andExpect(jsonPath("$.countsByType.tab_hidden").value(1))
                .andExpect(jsonPath("$.countsByType.copy_attempt").value(1))
                .andExpect(jsonPath("$.countsByType.consent_given").doesNotExist());

        putBody("/api/v1/faculty/proctoring/attempts/" + attempt + "/review", faculty,
                Map.of("outcome", "needs_discussion", "note", "Talk to the student")).andExpect(status().isOk())
                .andExpect(jsonPath("$.attempt.outcome").value("needs_discussion"))
                .andExpect(jsonPath("$.note").value("Talk to the student"));
        putBody("/api/v1/faculty/proctoring/attempts/" + attempt + "/review", faculty, Map.of("outcome", "guilty"))
                .andExpect(status().isBadRequest());

        // another teacher, and a student, reach nothing
        getAs("/api/v1/faculty/proctoring/attempts/" + attempt, otherFaculty).andExpect(status().isNotFound());
        getAs("/api/v1/faculty/proctoring/attempts", otherFaculty).andExpect(jsonPath("$.length()").value(0));
        getAs("/api/v1/faculty/proctoring/attempts", token).andExpect(status().isForbidden());
    }

    @Test
    void consentAndReturningToTheTestAreInTheTimelineButNotInTheCounts() throws Exception {
        String test = publishedTest(settings("basic", 5, false, false));
        String attempt = start(test, Map.of("consent", true));
        ageEvents();
        send(attempt, "tab_visible", null).andExpect(status().isOk()).andExpect(jsonPath("$.counted").value(false));
        ageEvents();
        send(attempt, "fullscreen_enter", null).andExpect(status().isOk());

        getAs("/api/v1/faculty/proctoring/attempts", faculty).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].warnings").value(0)).andExpect(jsonPath("$[0].eventCount").value(0));
        getAs("/api/v1/faculty/proctoring/attempts/" + attempt, faculty).andExpect(status().isOk())
                .andExpect(jsonPath("$.events.length()").value(3))
                .andExpect(jsonPath("$.events[0].type").value("consent_given"))
                .andExpect(jsonPath("$.countsByType").isEmpty());
    }

    @Test
    void aSecondSessionIsCountedAsAnEventButNotAsAWarning() throws Exception {
        String test = publishedTest(settings("basic", 5, false, false));
        String attempt = start(test, Map.of("consent", true));
        jdbc.update("INSERT INTO attempt_event (attempt_id, type, occurred_at, counted) VALUES (?::uuid, "
                + "'second_session', now(), false)", attempt);
        getAs("/api/v1/faculty/proctoring/attempts/" + attempt, faculty).andExpect(status().isOk())
                .andExpect(jsonPath("$.attempt.warnings").value(0))
                .andExpect(jsonPath("$.attempt.eventCount").value(1))
                .andExpect(jsonPath("$.countsByType.second_session").value(1));
    }

    @Test
    void theReportIsUnreachableWhileItsFeatureIsOff() throws Exception {
        jdbc.update("UPDATE feature_flag SET enabled = false WHERE key = 'proctoring.review'");
        getAs("/api/v1/faculty/proctoring/attempts", faculty).andExpect(status().isNotFound());
    }

    @Test
    void anAttemptKeepsItsOwnOrderEveryTimeItIsOpened() throws Exception {
        Map<String, Object> body = new HashMap<>(assessmentBody("Order", hoursFromNow(-1), hoursFromNow(24), 30, "8",
                1, null, List.of()));
        java.util.ArrayList<Map<String, Object>> picks = new java.util.ArrayList<>();
        for (int i = 0; i < 4; i++) {
            picks.add(pick(createQuestion(faculty, singleChoice("Order", "2")), "2"));
        }
        body.put("questions", picks);
        String id = id(postBody("/api/v1/faculty/assessments", faculty, body).andExpect(status().isCreated()));
        postBody("/api/v1/faculty/assessments/" + id + "/publish", faculty, Map.of()).andExpect(status().isOk());
        String attempt = start(id, Map.of());
        String first = order(attempt);
        assertThat(order(attempt)).isEqualTo(first);
        // a different seed gives a different order, so the order really comes from the seed
        long seed = jdbc.queryForObject("SELECT shuffle_seed FROM attempt", Long.class);
        jdbc.update("UPDATE attempt SET shuffle_seed = ?", seed + 7);
        String changed = order(attempt);
        assertThat(changed).isNotEqualTo(first);
    }

    /** The questions and the options of each, in the order the student is shown them. */
    private String order(String attempt) throws Exception {
        String body = getAs("/api/v1/student/attempts/" + attempt, token).andReturn().getResponse()
                .getContentAsString();
        return String.valueOf((Object) com.jayway.jsonpath.JsonPath.read(body, "$.questions[*]['id','options']"));
    }
}
