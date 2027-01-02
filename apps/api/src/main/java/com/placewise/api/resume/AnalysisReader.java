package com.placewise.api.resume;

import com.placewise.api.resume.ResumeDtos.AnalysisDetail;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * A small public door onto a student's analyses for features outside this package (the roadmap). It
 * returns the same checked, owner-only view the resume pages use.
 */
@Component
public class AnalysisReader {

    private final ResumeService service;
    private final JdbcTemplate jdbc;

    AnalysisReader(ResumeService service, JdbcTemplate jdbc) {
        this.service = service;
        this.jdbc = jdbc;
    }

    /** The student's newest analysis, with the skills as they edited them. */
    public Optional<AnalysisDetail> latest(UUID studentId) {
        List<UUID> ids = jdbc.query("SELECT id FROM resume_analysis WHERE student_id = ? "
                + "ORDER BY created_at DESC, id DESC LIMIT 1", (rs, i) -> rs.getObject(1, UUID.class), studentId);
        return ids.isEmpty() ? Optional.empty() : Optional.of(service.get(studentId, ids.get(0)));
    }
}
