package com.placewise.api.feature;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.placewise.api.support.IntegrationTestBase;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class FeatureControllerIntegrationTest extends IntegrationTestBase {

    private static final String ADMIN_FEATURES = "/api/v1/admin/features";

    private String admin;
    private String student;

    @BeforeEach
    void signedIn() throws Exception {
        insertUser("admin@college.edu", "ADMIN", "ACTIVE");
        admin = accessTokenFor("admin@college.edu");
        register("student@college.edu", "21CS001");
        student = accessTokenFor("student@college.edu");
    }

    // ---- helpers

    private ResultActions as(String token, org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder r)
            throws Exception {
        return mvc.perform(token == null ? r : r.header("Authorization", "Bearer " + token));
    }

    private ResultActions toggle(String key, boolean enabled, boolean confirm) throws Exception {
        return as(admin, patch(ADMIN_FEATURES + "/" + key).contentType(MediaType.APPLICATION_JSON)
                .content(json("{\"enabled\":%s,\"confirmCascade\":%s}", enabled, confirm)));
    }

    private boolean isOn(String key) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select enabled from feature_flag where key = ?",
                Boolean.class, key));
    }

    private List<String> featuresFor(String token) throws Exception {
        String body = as(token, get("/api/v1/features")).andExpect(status().isOk()).andReturn()
                .getResponse().getContentAsString();
        return JsonPath.read(body, "$.enabled");
    }

    private UUID createPreset(String name) throws Exception {
        String body = as(admin, post(ADMIN_FEATURES + "/presets").contentType(MediaType.APPLICATION_JSON)
                .content(json("{\"name\":\"%s\",\"description\":\"d\"}", name)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return UUID.fromString(JsonPath.read(body, "$.id"));
    }

    // ---- what each role sees

    @Test
    void roleSeesOnlyTheFeaturesSwitchedOnForIt() throws Exception {
        List<String> forStudent = featuresFor(student);
        assertThat(forStudent).contains("resume.analyzer", "resume.jd_match", "resume.ai_advice", "career.interests")
                .doesNotContain("admin.charts", "assessments.mock_tests", "tp.drives", "resume.upload");
        assertThat(featuresFor(admin)).containsExactly("admin.charts");
        as(null, get("/api/v1/features")).andExpect(status().isUnauthorized());
    }

    @Test
    void everyFutureFeatureStartsOffAndEveryBuiltOneStartsOn() {
        List<String> built = List.of("resume.analyzer", "resume.jd_match", "resume.ai_insights", "resume.ai_advice",
                "career.interests", "admin.charts");
        List<String> keys = jdbc.queryForList("select key from feature_flag", String.class);
        assertThat(keys).hasSizeGreaterThan(30).containsAll(built);
        for (String key : keys) {
            assertThat(isOn(key)).as(key).isEqualTo(built.contains(key));
        }
    }

    @Test
    void aFlagWhoseDependencyIsOffIsNeverReportedAsOn() throws Exception {
        // Not reachable through the API, but a bad edit in the database must not switch a feature on.
        jdbc.update("update feature_flag set enabled = true where key = 'assessments.mock_tests'");
        assertThat(featuresFor(student)).doesNotContain("assessments.mock_tests");
    }

    // ---- who may change flags

    @Test
    void onlyAdminsMayManageFeatures() throws Exception {
        as(null, get(ADMIN_FEATURES)).andExpect(status().isUnauthorized());
        insertUser("faculty@college.edu", "FACULTY", "ACTIVE");
        for (String token : List.of(student, accessTokenFor("faculty@college.edu"))) {
            as(token, get(ADMIN_FEATURES)).andExpect(status().isForbidden())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
            as(token, patch(ADMIN_FEATURES + "/career.interests").contentType(MediaType.APPLICATION_JSON)
                    .content("{\"enabled\":false}")).andExpect(status().isForbidden());
            as(token, get(ADMIN_FEATURES + "/presets")).andExpect(status().isForbidden());
            as(token, get(ADMIN_FEATURES + "/history")).andExpect(status().isForbidden());
        }
        assertThat(isOn("career.interests")).isTrue();
    }

    @Test
    void adminListsEveryFlagWithItsDependents() throws Exception {
        as(admin, get(ADMIN_FEATURES)).andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.key=='assessments.question_bank')].dependents[0]")
                        .value("assessments.mock_tests"))
                .andExpect(jsonPath("$[?(@.key=='assessments.mock_tests')].dependsOn[0]")
                        .value("assessments.question_bank"));
    }

    // ---- a disabled feature is unreachable

    @Test
    void disabledFeatureAnswers404ForTheBackend() throws Exception {
        as(student, get("/api/v1/me/career-interests")).andExpect(status().isOk());
        toggle("career.interests", false, false).andExpect(status().isOk());
        as(student, get("/api/v1/me/career-interests")).andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
        toggle("career.interests", true, false).andExpect(status().isOk());
        as(student, get("/api/v1/me/career-interests")).andExpect(status().isOk());
    }

    @Test
    void turningOffTheAnalyzerClosesEveryResumeEndpointIncludingItsChildren() throws Exception {
        as(student, get("/api/v1/resumes/analyses")).andExpect(status().isOk());
        // The analyzer has children (job match, advice, upload), so turning it off needs confirmation.
        toggle("resume.analyzer", false, false).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("cascade_required"));
        assertThat(isOn("resume.analyzer")).isTrue();
        toggle("resume.analyzer", false, true).andExpect(status().isOk());

        UUID id = UUID.randomUUID();
        as(student, get("/api/v1/resumes/analyses")).andExpect(status().isNotFound());
        as(student, post("/api/v1/resumes/analyze").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isNotFound());
        as(student, get("/api/v1/resumes/analyses/" + id + "/jd-matches")).andExpect(status().isNotFound());
        as(student, post("/api/v1/resumes/analyses/" + id + "/role-advice")).andExpect(status().isNotFound());
        assertThat(featuresFor(student)).doesNotContain("resume.analyzer", "resume.jd_match", "resume.ai_advice");
    }

    @Test
    void childFeatureCanBeOffWhileItsParentStaysOn() throws Exception {
        toggle("resume.jd_match", false, false).andExpect(status().isOk());
        UUID id = UUID.randomUUID();
        as(student, get("/api/v1/resumes/analyses/" + id + "/jd-matches")).andExpect(status().isNotFound());
        // The analyzer itself still answers (a missing analysis is a 404 of its own, with its own message).
        as(student, get("/api/v1/resumes/analyses")).andExpect(status().isOk());
    }

    @Test
    void adminChartsCanBeSwitchedOff() throws Exception {
        as(admin, get("/api/v1/admin/stats/departments")).andExpect(status().isOk());
        toggle("admin.charts", false, false).andExpect(status().isOk());
        as(admin, get("/api/v1/admin/stats/departments")).andExpect(status().isNotFound());
        as(admin, get("/api/v1/admin/overview")).andExpect(status().isOk());
    }

    @Test
    void aFeatureSwitchedOffForARoleIsUnreachableForThatRole() throws Exception {
        as(admin, patch(ADMIN_FEATURES + "/career.interests").contentType(MediaType.APPLICATION_JSON)
                .content("{\"allowedRoles\":[\"FACULTY\"]}")).andExpect(status().isOk());
        as(student, get("/api/v1/me/career-interests")).andExpect(status().isNotFound());
        assertThat(featuresFor(student)).doesNotContain("career.interests");
    }

    // ---- dependency rules

    @Test
    void cannotTurnOnAFeatureWhileItsDependencyIsOff() throws Exception {
        toggle("assessments.mock_tests", true, false).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("dependency_off"))
                .andExpect(jsonPath("$.errors.dependsOn").value("assessments.question_bank"));
        // Proctoring can't be on while mock tests are off.
        toggle("proctoring.monitoring", true, false).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("dependency_off"));
        assertThat(isOn("assessments.mock_tests")).isFalse();
        assertThat(isOn("proctoring.monitoring")).isFalse();

        toggle("assessments.question_bank", true, false).andExpect(status().isOk());
        toggle("assessments.mock_tests", true, false).andExpect(status().isOk());
        toggle("proctoring.monitoring", true, false).andExpect(status().isOk());
    }

    @Test
    void turningAParentOffTurnsItsWholeChainOffOnlyAfterConfirmation() throws Exception {
        toggle("assessments.question_bank", true, false).andExpect(status().isOk());
        toggle("assessments.mock_tests", true, false).andExpect(status().isOk());
        toggle("assessments.results", true, false).andExpect(status().isOk());
        toggle("proctoring.monitoring", true, false).andExpect(status().isOk());
        toggle("proctoring.review", true, false).andExpect(status().isOk());

        toggle("assessments.mock_tests", false, false).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("cascade_required"))
                .andExpect(jsonPath("$.errors.affected").value(org.hamcrest.Matchers.allOf(
                        org.hamcrest.Matchers.containsString("assessments.results"),
                        org.hamcrest.Matchers.containsString("proctoring.monitoring"),
                        org.hamcrest.Matchers.containsString("proctoring.review"))));
        assertThat(isOn("assessments.mock_tests")).isTrue();
        assertThat(isOn("proctoring.review")).isTrue();

        toggle("assessments.mock_tests", false, true).andExpect(status().isOk())
                .andExpect(jsonPath("$.changes.length()").value(4));
        assertThat(isOn("assessments.question_bank")).isTrue();
        for (String off : List.of("assessments.mock_tests", "assessments.results", "proctoring.monitoring",
                "proctoring.review")) {
            assertThat(isOn(off)).as(off).isFalse();
        }
    }

    @Test
    void turningOffALeafNeedsNoConfirmation() throws Exception {
        toggle("resume.ai_advice", false, false).andExpect(status().isOk())
                .andExpect(jsonPath("$.changes.length()").value(1));
    }

    @Test
    void rejectsAnUnknownFeatureAndAnUnknownRole() throws Exception {
        toggle("no.such.feature", true, false).andExpect(status().isNotFound());
        as(admin, patch(ADMIN_FEATURES + "/career.interests").contentType(MediaType.APPLICATION_JSON)
                .content("{\"allowedRoles\":[\"WIZARD\"]}")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.allowedRoles").exists());
    }

    // ---- audit

    @Test
    void everyChangeIsWrittenToTheAuditLogWithWhoWhenAndOldToNew() throws Exception {
        toggle("resume.ai_advice", false, false).andExpect(status().isOk());
        toggle("resume.ai_advice", true, false).andExpect(status().isOk());
        toggle("resume.analyzer", false, true).andExpect(status().isOk());

        List<Map<String, Object>> rows = jdbc.queryForList("select actor_label, action, target_key, "
                + "details->>'from' as from_value, details->>'to' as to_value, details->>'reason' as reason, "
                + "created_at from audit_event where action = 'feature.toggled' order by created_at, id");
        // Two for the advice flag, then the analyzer and its three enabled children (job match, insights, advice).
        assertThat(rows).hasSize(2 + 1 + 3)
                .allSatisfy(r -> {
                    assertThat(r.get("actor_label")).isEqualTo("admin@college.edu");
                    assertThat(r.get("created_at")).isNotNull();
                });
        assertThat(rows.get(0)).containsEntry("target_key", "resume.ai_advice")
                .containsEntry("from_value", "true").containsEntry("to_value", "false");
        assertThat(rows.get(1)).containsEntry("from_value", "false").containsEntry("to_value", "true");
        assertThat(rows.stream().filter(r -> r.get("reason") != null)).isNotEmpty();

        as(admin, get(ADMIN_FEATURES + "/history")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].actor").value("admin@college.edu"))
                .andExpect(jsonPath("$[0].details.to").exists());
    }

    @Test
    void roleChangesAreAudited() throws Exception {
        as(admin, patch(ADMIN_FEATURES + "/career.interests").contentType(MediaType.APPLICATION_JSON)
                .content("{\"allowedRoles\":[\"STUDENT\",\"FACULTY\"]}")).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("select count(*) from audit_event where action = 'feature.roles_changed' "
                + "and target_key = 'career.interests'", Integer.class)).isEqualTo(1);
    }

    // ---- presets

    @Test
    void presetSavesTheCurrentStateAndApplyingItRestoresIt() throws Exception {
        toggle("assessments.question_bank", true, false).andExpect(status().isOk());
        UUID review2 = createPreset("Review 2");
        // Move away from the saved state.
        toggle("assessments.question_bank", false, false).andExpect(status().isOk());
        toggle("resume.ai_advice", false, false).andExpect(status().isOk());

        as(admin, get(ADMIN_FEATURES + "/presets/" + review2 + "/preview")).andExpect(status().isOk())
                .andExpect(jsonPath("$.changes.length()").value(2))
                .andExpect(jsonPath("$.changes[?(@.key=='assessments.question_bank')].to").value(true))
                .andExpect(jsonPath("$.changes[?(@.key=='resume.ai_advice')].to").value(true));
        // Previewing changes nothing.
        assertThat(isOn("assessments.question_bank")).isFalse();

        as(admin, post(ADMIN_FEATURES + "/presets/" + review2 + "/apply")).andExpect(status().isOk())
                .andExpect(jsonPath("$.changes.length()").value(2));
        assertThat(isOn("assessments.question_bank")).isTrue();
        assertThat(isOn("resume.ai_advice")).isTrue();
        assertThat(jdbc.queryForObject("select count(*) from audit_event where action = 'feature.preset_applied' "
                + "and target_key = 'Review 2'", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from audit_event where action = 'feature.preset_created'",
                Integer.class)).isEqualTo(1);
    }

    @Test
    void applyingAPresetThatLeavesAChildOnWithoutItsParentKeepsTheChildOff() throws Exception {
        String flags = "{\"assessments.mock_tests\": true, \"assessments.question_bank\": false}";
        UUID id = jdbc.queryForObject("insert into feature_preset (name, description, flags) "
                + "values ('Broken', '', ?::jsonb) returning id", UUID.class, flags);
        as(admin, get(ADMIN_FEATURES + "/presets/" + id + "/preview")).andExpect(status().isOk())
                .andExpect(jsonPath("$.adjusted[0]").value("assessments.mock_tests"))
                .andExpect(jsonPath("$.changes.length()").value(0));
        as(admin, post(ADMIN_FEATURES + "/presets/" + id + "/apply")).andExpect(status().isOk());
        assertThat(isOn("assessments.mock_tests")).isFalse();
    }

    @Test
    void presetIgnoresKeysItDoesNotKnowAndKeepsFlagsItDoesNotMention() throws Exception {
        UUID id = jdbc.queryForObject("insert into feature_preset (name, description, flags) "
                + "values ('Old', '', ?::jsonb) returning id", UUID.class, "{\"gone.feature\": true}");
        as(admin, post(ADMIN_FEATURES + "/presets/" + id + "/apply")).andExpect(status().isOk())
                .andExpect(jsonPath("$.changes.length()").value(0));
        assertThat(isOn("resume.analyzer")).isTrue();
    }

    @Test
    void presetNamesAreUniqueAndPresetsCanBeDeleted() throws Exception {
        UUID id = createPreset("Final review");
        as(admin, post(ADMIN_FEATURES + "/presets").contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"final REVIEW\"}")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errors.name").exists());
        as(admin, post(ADMIN_FEATURES + "/presets").contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"  \"}")).andExpect(status().isBadRequest());
        as(admin, get(ADMIN_FEATURES + "/presets")).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].enabledCount").value(6));
        as(admin, delete(ADMIN_FEATURES + "/presets/" + id)).andExpect(status().isNoContent());
        as(admin, get(ADMIN_FEATURES + "/presets/" + id + "/preview")).andExpect(status().isNotFound());
        as(admin, post(ADMIN_FEATURES + "/presets/" + id + "/apply")).andExpect(status().isNotFound());
    }
}
