package com.placewise.api.coding;

import com.placewise.api.coding.CodingDtos.AdminProblemDetail;
import com.placewise.api.coding.CodingDtos.AdminProblemRow;
import com.placewise.api.coding.CodingDtos.AdminSubmissionDetail;
import com.placewise.api.coding.CodingDtos.AdminSubmissionPage;
import com.placewise.api.coding.CodingDtos.AdminSubmissionRow;
import com.placewise.api.coding.CodingDtos.AdminTest;
import com.placewise.api.coding.CodingDtos.ProblemRequest;
import com.placewise.api.coding.CodingDtos.TestInput;
import com.placewise.api.common.ApiException;
import com.placewise.api.user.Role;
import java.net.URI;
import java.sql.PreparedStatement;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Writing problems and their tests, for faculty and admins. The hidden tests are returned here, to the
 * person who wrote them, and nowhere else. The starter problems are read only: they come from the
 * seed file and would be overwritten by it.
 */
@Service
class CodingAuthoringService {

    private static final Set<String> DIFFICULTIES = Set.of("easy", "medium", "hard");
    private static final Set<String> STATUSES = Set.of("draft", "published");
    private static final int MAX_SAMPLES = 5;

    private final JdbcTemplate jdbc;
    private final JsonMapper json;

    CodingAuthoringService(JdbcTemplate jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    List<AdminProblemRow> list(UUID me, Role role) {
        return jdbc.query("""
                SELECT p.id, p.title, p.difficulty, p.topics, p.status, p.seed_key, p.created_by,
                       (SELECT count(*) FROM coding_test t WHERE t.problem_id = p.id AND t.sample) AS samples,
                       (SELECT count(*) FROM coding_test t WHERE t.problem_id = p.id AND NOT t.sample) AS hidden,
                       (SELECT count(*) FROM coding_submission s WHERE s.problem_id = p.id) AS submissions
                FROM coding_problem p
                ORDER BY CASE p.difficulty WHEN 'easy' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, p.title
                """, (rs, i) -> new AdminProblemRow(rs.getObject("id", UUID.class), rs.getString("title"),
                rs.getString("difficulty"), CodingService.topics(rs.getArray("topics")), rs.getString("status"),
                rs.getString("seed_key") == null ? "faculty" : "seed", rs.getInt("samples"), rs.getInt("hidden"),
                rs.getInt("submissions"), canEdit(rs.getString("seed_key"), rs.getObject("created_by", UUID.class), me,
                        role)));
    }

    AdminProblemDetail get(UUID me, Role role, UUID id) {
        List<AdminProblemDetail> found = jdbc.query("""
                SELECT id, title, statement, constraints, difficulty, topics, similar_url, status, seed_key, created_by
                FROM coding_problem WHERE id = ?
                """, (rs, i) -> new AdminProblemDetail(rs.getObject("id", UUID.class), rs.getString("title"),
                rs.getString("statement"), rs.getString("constraints"), rs.getString("difficulty"),
                CodingService.topics(rs.getArray("topics")), rs.getString("similar_url"), rs.getString("status"),
                rs.getString("seed_key") == null ? "faculty" : "seed",
                canEdit(rs.getString("seed_key"), rs.getObject("created_by", UUID.class), me, role), tests(id)), id);
        if (found.isEmpty()) {
            throw ApiException.notFound("Problem not found.");
        }
        return found.get(0);
    }

    @Transactional
    AdminProblemDetail create(UUID me, Role role, ProblemRequest r) {
        check(r);
        GeneratedKeyHolder keys = new GeneratedKeyHolder();
        String starter = json.writeValueAsString(StarterCode.all());
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement("""
                    INSERT INTO coding_problem (title, statement, constraints, difficulty, topics, starter_code,
                        similar_url, status, created_by)
                    VALUES (?, ?, ?, ?, ?, ?::jsonb, ?, ?, ?)
                    """, new String[] {"id"});
            bind(con, ps, r, starter);
            ps.setObject(9, me);
            return ps;
        }, keys);
        UUID id = (UUID) keys.getKeys().get("id");
        replaceTests(id, r.tests());
        return get(me, role, id);
    }

    @Transactional
    AdminProblemDetail update(UUID me, Role role, UUID id, ProblemRequest r) {
        requireEditable(me, role, id);
        check(r);
        String starter = json.writeValueAsString(StarterCode.all());
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement("""
                    UPDATE coding_problem SET title = ?, statement = ?, constraints = ?, difficulty = ?, topics = ?,
                        starter_code = ?::jsonb, similar_url = ?, status = ?, updated_at = now()
                    WHERE id = ?
                    """);
            bind(con, ps, r, starter);
            ps.setObject(9, id);
            return ps;
        });
        replaceTests(id, r.tests());
        return get(me, role, id);
    }

    /** A problem nobody has submitted to can be deleted; one with submissions should be unpublished. */
    @Transactional
    void delete(UUID me, Role role, UUID id) {
        requireEditable(me, role, id);
        Integer submissions = jdbc.queryForObject("SELECT count(*) FROM coding_submission WHERE problem_id = ?",
                Integer.class, id);
        if (submissions != null && submissions > 0) {
            throw ApiException.conflict("Students have submitted to this problem. Unpublish it instead.", Map.of());
        }
        jdbc.update("DELETE FROM coding_problem WHERE id = ?", id);
    }

    // --- Admin: submissions ---

    /** What an admin can narrow the submissions by. Every field is optional. */
    record SubmissionFilter(String student, UUID problemId, String verdict, java.time.LocalDate from,
            java.time.LocalDate to) {}

    AdminSubmissionPage submissions(SubmissionFilter f, int page, int size) {
        StringBuilder where = new StringBuilder(" WHERE 1 = 1");
        List<Object> args = new java.util.ArrayList<>();
        if (f.student() != null && !f.student().isBlank()) {
            where.append(" AND (u.full_name ILIKE ? OR u.email ILIKE ? OR sp.roll_no ILIKE ?)");
            String like = "%" + f.student().strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            args.add(like);
            args.add(like);
            args.add(like);
        }
        if (f.problemId() != null) {
            where.append(" AND s.problem_id = ?");
            args.add(f.problemId());
        }
        if (f.verdict() != null && !f.verdict().isBlank()) {
            where.append(" AND s.verdict = ?");
            args.add(f.verdict());
        }
        if (f.from() != null) {
            where.append(" AND s.created_at >= ?");
            args.add(java.sql.Timestamp.from(f.from().atStartOfDay(java.time.ZoneOffset.UTC).toInstant()));
        }
        if (f.to() != null) {
            where.append(" AND s.created_at < ?");
            args.add(java.sql.Timestamp.from(f.to().plusDays(1).atStartOfDay(java.time.ZoneOffset.UTC).toInstant()));
        }
        String from = """
                 FROM coding_submission s
                JOIN app_user u ON u.id = s.student_id
                LEFT JOIN student sp ON sp.user_id = u.id
                JOIN coding_problem p ON p.id = s.problem_id""";
        Integer total = jdbc.queryForObject("SELECT count(*)" + from + where, Integer.class, args.toArray());
        int safeSize = Math.min(Math.max(size, 1), 100);
        int safePage = Math.max(page, 0);
        List<Object> pageArgs = new java.util.ArrayList<>(args);
        pageArgs.add(safeSize);
        pageArgs.add(safePage * safeSize);
        List<AdminSubmissionRow> rows = jdbc.query("""
                SELECT s.id, u.full_name, u.email, s.problem_id, p.title, s.language, s.verdict, s.passed, s.total,
                       s.created_at""" + from + where + " ORDER BY s.created_at DESC LIMIT ? OFFSET ?",
                (rs, i) -> new AdminSubmissionRow(rs.getObject("id", UUID.class), rs.getString("full_name"),
                        rs.getString("email"), rs.getObject("problem_id", UUID.class), rs.getString("title"),
                        rs.getString("language"), rs.getString("verdict"), rs.getInt("passed"), rs.getInt("total"),
                        rs.getTimestamp("created_at").toInstant()), pageArgs.toArray());
        return new AdminSubmissionPage(rows, total == null ? 0 : total, safePage, safeSize);
    }

    AdminSubmissionDetail submission(UUID id) {
        List<AdminSubmissionDetail> found = jdbc.query("""
                SELECT s.id, u.full_name, u.email, sp.roll_no, s.problem_id, p.title, s.language, s.code, s.verdict,
                       s.passed, s.total, s.runtime_ms, s.created_at
                FROM coding_submission s
                JOIN app_user u ON u.id = s.student_id
                LEFT JOIN student sp ON sp.user_id = u.id
                JOIN coding_problem p ON p.id = s.problem_id
                WHERE s.id = ?
                """, (rs, i) -> new AdminSubmissionDetail(rs.getObject("id", UUID.class), rs.getString("full_name"),
                rs.getString("email"), rs.getString("roll_no"), rs.getObject("problem_id", UUID.class),
                rs.getString("title"), rs.getString("language"), rs.getString("code"), rs.getString("verdict"),
                rs.getInt("passed"), rs.getInt("total"), (Integer) rs.getObject("runtime_ms"),
                rs.getTimestamp("created_at").toInstant()), id);
        if (found.isEmpty()) {
            throw ApiException.notFound("Submission not found.");
        }
        return found.get(0);
    }

    void deleteSubmission(UUID id) {
        if (jdbc.update("DELETE FROM coding_submission WHERE id = ?", id) == 0) {
            throw ApiException.notFound("Submission not found.");
        }
    }

    // --- Helpers ---

    private void bind(java.sql.Connection con, PreparedStatement ps, ProblemRequest r, String starter)
            throws java.sql.SQLException {
        ps.setString(1, r.title().strip());
        ps.setString(2, r.statement().strip());
        ps.setString(3, r.constraints() == null ? "" : r.constraints().strip());
        ps.setString(4, r.difficulty());
        ps.setArray(5, con.createArrayOf("text", r.topics().stream().map(String::strip).toArray()));
        ps.setString(6, starter);
        String link = r.similarUrl() == null ? "" : r.similarUrl().strip();
        ps.setString(7, link.isEmpty() ? null : link);
        ps.setString(8, r.status());
    }

    private void replaceTests(UUID id, List<TestInput> tests) {
        jdbc.update("DELETE FROM coding_test WHERE problem_id = ?", id);
        int position = 1;
        for (TestInput t : tests) {
            jdbc.update("""
                    INSERT INTO coding_test (problem_id, position, sample, input, expected_output, explanation)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """, id, position++, t.sample(), t.input(), t.output(),
                    t.explanation() == null || t.explanation().isBlank() ? null : t.explanation().strip());
        }
    }

    private List<AdminTest> tests(UUID id) {
        return jdbc.query("""
                SELECT position, sample, input, expected_output, explanation FROM coding_test
                WHERE problem_id = ? ORDER BY position
                """, (rs, i) -> new AdminTest(rs.getInt(1), rs.getBoolean(2), rs.getString(3), rs.getString(4),
                rs.getString(5)), id);
    }

    private void requireEditable(UUID me, Role role, UUID id) {
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT seed_key, created_by FROM coding_problem WHERE id = ?", id);
        if (rows.isEmpty()) {
            throw ApiException.notFound("Problem not found.");
        }
        Map<String, Object> row = rows.get(0);
        if (!canEdit((String) row.get("seed_key"), (UUID) row.get("created_by"), me, role)) {
            throw ApiException.forbidden("not_editable", "Starter problems are read only, and so are other people's.");
        }
    }

    /** The starter problems are read only. Otherwise the author may edit, and so may any admin. */
    static boolean canEdit(String seedKey, UUID createdBy, UUID me, Role role) {
        return seedKey == null && (role == Role.ADMIN || me.equals(createdBy));
    }

    private static void check(ProblemRequest r) {
        Map<String, String> errors = new LinkedHashMap<>();
        if (!DIFFICULTIES.contains(r.difficulty())) {
            errors.put("difficulty", "Choose easy, medium or hard.");
        }
        if (!STATUSES.contains(r.status())) {
            errors.put("status", "Choose draft or published.");
        }
        long samples = r.tests().stream().filter(TestInput::sample).count();
        long hidden = r.tests().size() - samples;
        if (samples < 1 || samples > MAX_SAMPLES) {
            errors.put("tests", "Add between 1 and " + MAX_SAMPLES + " sample tests.");
        } else if (hidden < 1) {
            errors.put("tests", "Add at least one hidden test.");
        }
        String link = r.similarUrl() == null ? "" : r.similarUrl().strip();
        if (!link.isEmpty() && !isWebLink(link)) {
            errors.put("similarUrl", "Enter a full web address starting with https://");
        }
        if (!errors.isEmpty()) {
            throw ApiException.invalid("Some fields need attention.", errors);
        }
    }

    private static boolean isWebLink(String link) {
        try {
            URI uri = URI.create(link);
            return ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme())) && uri.getHost() != null;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
