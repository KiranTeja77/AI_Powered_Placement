package com.placewise.api.admin;

import com.placewise.api.admin.AdminDtos.DepartmentCount;
import com.placewise.api.admin.AdminDtos.RecentSignIn;
import com.placewise.api.admin.AdminDtos.SignInDay;
import com.placewise.api.admin.AdminDtos.SignupWeek;
import com.placewise.api.user.Role;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Aggregates for the admin charts. Days and weeks are UTC; periods with nothing are zero-filled. */
@Service
class AdminStatsService {

    private final JdbcTemplate jdbc;
    private final Clock clock;

    AdminStatsService(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    private LocalDate today() {
        return LocalDate.now(clock.withZone(ZoneOffset.UTC));
    }

    private static Timestamp startOf(LocalDate day) {
        return Timestamp.from(day.atStartOfDay().toInstant(ZoneOffset.UTC));
    }

    /** Accounts created per week, oldest first, ending with the current week. */
    @Transactional(readOnly = true)
    List<SignupWeek> signups(int weeks) {
        LocalDate thisWeek = today().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        LocalDate first = thisWeek.minusWeeks(weeks - 1L);
        Map<LocalDate, Map<String, Long>> byWeek = new LinkedHashMap<>();
        for (int i = 0; i < weeks; i++) {
            Map<String, Long> zero = new LinkedHashMap<>();
            for (Role role : Role.values()) {
                zero.put(role.name(), 0L);
            }
            byWeek.put(first.plusWeeks(i), zero);
        }
        jdbc.query("""
                SELECT (created_at AT TIME ZONE 'UTC')::date AS day, role, count(*) AS n
                FROM app_user WHERE created_at >= ? GROUP BY 1, 2
                """, rs -> {
            LocalDate week = rs.getObject("day", LocalDate.class).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            Map<String, Long> counts = byWeek.get(week);
            if (counts != null) {
                counts.merge(rs.getString("role"), rs.getLong("n"), Long::sum);
            }
        }, startOf(first));
        List<SignupWeek> out = new ArrayList<>();
        byWeek.forEach((week, counts) -> out.add(new SignupWeek(week, counts)));
        return out;
    }

    /** Students per department, most first. Departments without students are left out. */
    @Transactional(readOnly = true)
    List<DepartmentCount> departments() {
        return jdbc.query("""
                SELECT d.code, d.name, count(*) AS n
                FROM student s JOIN department d ON d.id = s.department_id
                GROUP BY d.id, d.code, d.name
                ORDER BY n DESC, d.code
                """, (rs, i) -> new DepartmentCount(rs.getString("code"), rs.getString("name"), rs.getLong("n")));
    }

    /** Distinct users signing in per day, oldest first, ending today. */
    @Transactional(readOnly = true)
    List<SignInDay> signIns(int days) {
        LocalDate first = today().minusDays(days - 1L);
        Map<LocalDate, Long> counts = new HashMap<>();
        jdbc.query("""
                SELECT (signed_in_at AT TIME ZONE 'UTC')::date AS day, count(DISTINCT user_id) AS n
                FROM sign_in_event WHERE signed_in_at >= ? GROUP BY 1
                """, rs -> {
            counts.put(rs.getObject("day", LocalDate.class), rs.getLong("n"));
        }, startOf(first));
        List<SignInDay> out = new ArrayList<>();
        for (int i = 0; i < days; i++) {
            LocalDate day = first.plusDays(i);
            out.add(new SignInDay(day, counts.getOrDefault(day, 0L)));
        }
        return out;
    }

    /** The latest sign-ins, one per person, newest first. */
    @Transactional(readOnly = true)
    List<RecentSignIn> recentSignIns(int limit) {
        return jdbc.query("""
                SELECT u.id, u.full_name, u.role, last.at
                FROM (SELECT user_id, max(signed_in_at) AS at FROM sign_in_event GROUP BY user_id) last
                JOIN app_user u ON u.id = last.user_id
                ORDER BY last.at DESC LIMIT ?
                """, (rs, i) -> new RecentSignIn(rs.getObject("id", UUID.class), rs.getString("full_name"),
                Role.valueOf(rs.getString("role")), rs.getTimestamp("at").toInstant()), limit);
    }
}
