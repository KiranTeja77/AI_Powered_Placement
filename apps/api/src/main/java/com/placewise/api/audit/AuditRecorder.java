package com.placewise.api.audit;

import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

/**
 * Writes one row to {@code audit_event}: who (account and e-mail at the time), what, on which
 * target, and the details (old and new values). It joins the caller's transaction, so a change and
 * its audit row are saved together or not at all. Never put resume text or secrets in details.
 */
@Component
public class AuditRecorder {

    private final JdbcTemplate jdbc;
    private final ObjectMapper json;

    AuditRecorder(JdbcTemplate jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public void record(UUID actorId, String action, String targetType, String targetKey,
            Map<String, Object> details) {
        String label = actorId == null ? "system" : jdbc.query(
                "select email from app_user where id = ?", rs -> rs.next() ? rs.getString(1) : "unknown account",
                actorId);
        jdbc.update("insert into audit_event (actor_id, actor_label, action, target_type, target_key, details) "
                + "values (?, ?, ?, ?, ?, ?::jsonb)",
                actorId, label, action, targetType, targetKey, json.writeValueAsString(details));
    }
}
