package com.placewise.api.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.placewise.api.support.IntegrationTestBase;
import java.util.List;
import org.junit.jupiter.api.Test;

class AdminStatsControllerIntegrationTest extends IntegrationTestBase {

    private static final List<String> URLS = List.of(
            "/api/v1/admin/stats/signups?weeks=12",
            "/api/v1/admin/stats/departments",
            "/api/v1/admin/stats/sign-ins?days=30",
            "/api/v1/admin/stats/recent-sign-ins");

    private String adminToken() throws Exception {
        insertUser("admin@college.edu", "ADMIN", "ACTIVE");
        return accessTokenFor("admin@college.edu");
    }

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder as(String url, String token) {
        return get(url).header("Authorization", "Bearer " + token);
    }

    @Test
    void onlyAdminsCanReadStats() throws Exception {
        register("student@college.edu", "21CS001");
        String student = accessTokenFor("student@college.edu");
        insertUser("faculty@college.edu", "FACULTY", "ACTIVE");
        String faculty = accessTokenFor("faculty@college.edu");
        for (String url : URLS) {
            mvc.perform(get(url)).andExpect(status().isUnauthorized());
            mvc.perform(as(url, student)).andExpect(status().isForbidden());
            mvc.perform(as(url, faculty)).andExpect(status().isForbidden());
        }
    }

    @Test
    void signupsAreZeroFilledPerWeekAndRole() throws Exception {
        String admin = adminToken();
        register("student@college.edu", "21CS001");
        // An account from three weeks ago lands in an earlier bucket, not this week's.
        jdbc.update("update app_user set created_at = now() - interval '21 days' where email = 'student@college.edu'");

        mvc.perform(as("/api/v1/admin/stats/signups?weeks=12", admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(12))
                .andExpect(jsonPath("$[11].counts.ADMIN").value(1))
                .andExpect(jsonPath("$[11].counts.STUDENT").value(0))
                .andExpect(jsonPath("$[0].counts.length()").value(5))
                .andExpect(jsonPath("$[0].counts.FACULTY").value(0));
        String body = mvc.perform(as("/api/v1/admin/stats/signups?weeks=12", admin)).andReturn()
                .getResponse().getContentAsString();
        int students = ((List<Integer>) com.jayway.jsonpath.JsonPath.read(body, "$[*].counts.STUDENT"))
                .stream().mapToInt(Integer::intValue).sum();
        assertThat(students).isEqualTo(1);
        // The weeks run oldest first, seven days apart.
        List<String> weeks = com.jayway.jsonpath.JsonPath.read(body, "$[*].week");
        assertThat(java.time.LocalDate.parse(weeks.get(1))).isEqualTo(java.time.LocalDate.parse(weeks.get(0)).plusWeeks(1));
    }

    @Test
    void signupsRejectAnOutOfRangePeriod() throws Exception {
        String admin = adminToken();
        mvc.perform(as("/api/v1/admin/stats/signups?weeks=0", admin)).andExpect(status().isBadRequest());
        mvc.perform(as("/api/v1/admin/stats/signups?weeks=53", admin)).andExpect(status().isBadRequest());
    }

    @Test
    void departmentsCountStudentsMostFirst() throws Exception {
        String admin = adminToken();
        register("a@college.edu", "21CS001");
        register("b@college.edu", "21CS002");
        mvc.perform(as("/api/v1/admin/stats/departments", admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].code").value("CSE"))
                .andExpect(jsonPath("$[0].students").value(2));
    }

    @Test
    void signInsCountDistinctUsersPerDay() throws Exception {
        String admin = adminToken();
        // Signing in twice as the same person is one user for the day.
        accessTokenFor("admin@college.edu");
        register("student@college.edu", "21CS001");
        accessTokenFor("student@college.edu");
        // And one from ten days ago.
        jdbc.update("insert into sign_in_event (user_id, signed_in_at) "
                + "select id, now() - interval '10 days' from app_user where email = 'student@college.edu'");

        String body = mvc.perform(as("/api/v1/admin/stats/sign-ins?days=30", admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(30))
                .andExpect(jsonPath("$[29].users").value(2))
                .andReturn().getResponse().getContentAsString();
        List<Integer> users = com.jayway.jsonpath.JsonPath.read(body, "$[*].users");
        assertThat(users.stream().mapToInt(Integer::intValue).sum()).isEqualTo(3);
    }

    @Test
    void failedSignInsAreNotRecorded() throws Exception {
        adminToken();
        mvc.perform(login("admin@college.edu", "wrong-Passw0rd", "10.1.1.1")).andExpect(status().isUnauthorized());
        Integer events = jdbc.queryForObject("select count(*) from sign_in_event", Integer.class);
        assertThat(events).isEqualTo(1);
    }

    @Test
    void recentSignInsListEachPersonOnceNewestFirst() throws Exception {
        String admin = adminToken();
        register("student@college.edu", "21CS001");
        accessTokenFor("student@college.edu");
        mvc.perform(as("/api/v1/admin/stats/recent-sign-ins?limit=5", admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].role").value("STUDENT"))
                .andExpect(jsonPath("$[1].role").value("ADMIN"));
    }
}
