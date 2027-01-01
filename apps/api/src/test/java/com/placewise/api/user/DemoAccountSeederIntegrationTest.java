package com.placewise.api.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.placewise.api.common.AppProperties;
import com.placewise.api.student.StudentRepository;
import com.placewise.api.support.IntegrationTestBase;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.context.TestPropertySource;

@TestPropertySource(properties = "app.seed-demo-accounts=true")
class DemoAccountSeederIntegrationTest extends IntegrationTestBase {

    @Autowired DemoAccountSeeder seeder;
    @Autowired AppProperties props;
    @Autowired AppUserRepository users;
    @Autowired StudentRepository students;
    @Autowired DepartmentRepository departments;
    @Autowired Clock clock;

    private DemoAccountSeeder seederWith(boolean enabled, String... profiles) {
        AppProperties p = new AppProperties(props.webOrigin(), props.jwt(), props.auth(), props.cookie(),
                props.mail(), props.admin(), props.ai(), enabled, props.upload(), props.coding());
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles(profiles);
        return new DemoAccountSeeder(p, env, users, students, departments, encoder, clock);
    }

    private int count(String sql) {
        return jdbc.queryForObject(sql, Integer.class);
    }

    @Test
    void createsAllSixAccountsAndTheyCanSignInToTheirHomes() throws Exception {
        seeder.run(null);

        assertThat(count("select count(*) from app_user")).isEqualTo(6);
        assertThat(count("select count(*) from student")).isEqualTo(2);
        Map<String, String> roles = Map.of(
                "student@place.com", "STUDENT", "student2@place.com", "STUDENT",
                "faculty@place.com", "FACULTY", "tp@place.com", "TP_HEAD",
                "recruiter@place.com", "RECRUITER", "admin@place.com", "ADMIN");
        for (var e : roles.entrySet()) {
            mvc.perform(login(e.getKey(), "Test@123", "10.8.0." + Math.abs(e.getKey().hashCode() % 200)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.user.role").value(e.getValue()));
        }
        // Roll numbers work as the sign-in identifier too, and the details match the brief.
        mvc.perform(login("DEMO0002", "Test@123", "10.8.1.1")).andExpect(status().isOk())
                .andExpect(jsonPath("$.user.fullName").value("Demo Student Two"))
                .andExpect(jsonPath("$.user.department.code").value("ECE"))
                .andExpect(jsonPath("$.user.student.graduationYear").value(2027));
        // Staff are active with a password already set: no pending invite, no email.
        assertThat(count("select count(*) from app_user where invite_pending or status <> 'ACTIVE'")).isZero();
        assertThat(mailer.sent()).isEmpty();
        assertThat(jdbc.queryForObject("select d.code from app_user u join department d on d.id = u.department_id "
                + "where u.email = 'faculty@place.com'", String.class)).isEqualTo("CSE");
        // Accounts only.
        assertThat(count("select count(*) from resume_analysis")).isZero();
    }

    @Test
    void aSecondRunChangesNothingAndNeverOverwritesAPassword() throws Exception {
        seeder.run(null);
        jdbc.update("update app_user set password_hash = ? where email = 'faculty@place.com'",
                encoder.encode("Chosen-Pass1"));
        String before = jdbc.queryForObject("select string_agg(id::text || password_hash, ',' order by email) "
                + "from app_user", String.class);

        seeder.run(null);

        assertThat(count("select count(*) from app_user")).isEqualTo(6);
        assertThat(count("select count(*) from student")).isEqualTo(2);
        assertThat(jdbc.queryForObject("select string_agg(id::text || password_hash, ',' order by email) "
                + "from app_user", String.class)).isEqualTo(before);
        mvc.perform(login("faculty@place.com", "Chosen-Pass1", "10.8.2.1")).andExpect(status().isOk());
    }

    @Test
    void skipsOnlyTheAccountsThatAlreadyExist() {
        insertUser("tp@place.com", "FACULTY", "ACTIVE");
        seeder.run(null);
        assertThat(count("select count(*) from app_user")).isEqualTo(6);
        assertThat(jdbc.queryForObject("select role from app_user where email = 'tp@place.com'", String.class))
                .isEqualTo("FACULTY");
    }

    @Test
    void createsNothingWhenDisabled() {
        seederWith(false).run(null);
        assertThat(count("select count(*) from app_user")).isZero();
    }

    @Test
    void refusesToStartUnderAProductionProfile() {
        for (String profile : List.of("prod", "production")) {
            assertThatThrownBy(() -> seederWith(true, profile))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("production");
        }
        // Disabled under production is fine, and enabled under any other profile is fine.
        seederWith(false, "prod");
        seederWith(true, "dev");
    }
}
