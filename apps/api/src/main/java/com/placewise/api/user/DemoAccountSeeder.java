package com.placewise.api.user;

import com.placewise.api.common.AppProperties;
import com.placewise.api.student.Student;
import com.placewise.api.student.StudentRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Creates six demo accounts (one student pair and one account per other role) for local
 * development and project demos, when APP_SEED_DEMO_ACCOUNTS is true. Accounts only: no scores,
 * drives or other records. An account that already exists is skipped, never changed. The password
 * is shared and public, so startup fails if this is enabled under a production profile.
 */
@Component
class DemoAccountSeeder implements ApplicationRunner {

    static final String PASSWORD = "Test@123";

    private static final Logger log = LoggerFactory.getLogger(DemoAccountSeeder.class);

    private record Demo(String email, String name, Role role, String department, String rollNo, Integer year) {}

    private static final List<Demo> ACCOUNTS = List.of(
            new Demo("student@place.com", "Demo Student", Role.STUDENT, "CSE", "DEMO0001", 2027),
            new Demo("student2@place.com", "Demo Student Two", Role.STUDENT, "ECE", "DEMO0002", 2027),
            new Demo("faculty@place.com", "Demo Faculty", Role.FACULTY, "CSE", null, null),
            new Demo("tp@place.com", "Demo T&P Head", Role.TP_HEAD, null, null, null),
            new Demo("recruiter@place.com", "Demo Recruiter", Role.RECRUITER, null, null, null),
            new Demo("admin@place.com", "Demo Admin", Role.ADMIN, null, null, null));

    private final boolean enabled;
    private final AppUserRepository users;
    private final StudentRepository students;
    private final DepartmentRepository departments;
    private final PasswordEncoder encoder;
    private final Clock clock;

    DemoAccountSeeder(AppProperties props, Environment environment, AppUserRepository users,
            StudentRepository students, DepartmentRepository departments, PasswordEncoder encoder,
            Clock clock) {
        this.enabled = props.seedDemoAccounts();
        if (enabled && environment.acceptsProfiles(Profiles.of("prod", "production"))) {
            throw new IllegalStateException("APP_SEED_DEMO_ACCOUNTS is true under a production profile. "
                    + "Demo accounts share a public password and must never exist in production.");
        }
        this.users = users;
        this.students = students;
        this.departments = departments;
        this.encoder = encoder;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!enabled) {
            return;
        }
        Instant now = clock.instant();
        String hash = encoder.encode(PASSWORD);
        for (Demo demo : ACCOUNTS) {
            String email = demo.email().toLowerCase(Locale.ROOT);
            if (users.existsByEmailIgnoreCase(email)
                    || (demo.rollNo() != null && students.existsByRollNo(demo.rollNo()))) {
                log.info("Demo account {} already exists, skipped", email);
                continue;
            }
            Department department = demo.department() == null ? null : departments.findAllByOrderByCodeAsc()
                    .stream().filter(d -> d.getCode().equals(demo.department())).findFirst().orElse(null);
            AppUser user = users.saveAndFlush(new AppUser(email, hash, demo.name(), demo.role(), department, now));
            if (demo.role() == Role.STUDENT) {
                students.save(new Student(user.getId(), demo.rollNo(), department, demo.year(), now));
            }
            log.info("Created demo account {} ({})", email, demo.role());
        }
    }
}
