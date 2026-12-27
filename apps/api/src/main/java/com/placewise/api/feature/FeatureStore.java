package com.placewise.api.feature;

import java.sql.Array;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** Reads and writes {@code feature_flag}, {@code feature_preset} and the audit trail rows about them. */
@Repository
class FeatureStore {

    record PresetRow(UUID id, String name, String description, String flagsJson, Instant createdAt) {}

    private static final String FLAG_COLUMNS =
            "key, name, description, module, enabled, allowed_roles, depends_on, sort_order, updated_at";

    private static final RowMapper<FeatureFlag> FLAG = (rs, i) -> new FeatureFlag(
            rs.getString("key"), rs.getString("name"), rs.getString("description"), rs.getString("module"),
            rs.getBoolean("enabled"), strings(rs.getArray("allowed_roles")), strings(rs.getArray("depends_on")),
            rs.getInt("sort_order"), rs.getTimestamp("updated_at").toInstant());

    private static final RowMapper<PresetRow> PRESET = (rs, i) -> new PresetRow(
            rs.getObject("id", UUID.class), rs.getString("name"), rs.getString("description"),
            rs.getString("flags"), rs.getTimestamp("created_at").toInstant());

    private final JdbcTemplate jdbc;

    FeatureStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private static List<String> strings(Array array) throws SQLException {
        return array == null ? List.of() : Arrays.asList((String[]) array.getArray());
    }

    List<FeatureFlag> all() {
        return jdbc.query("select " + FLAG_COLUMNS + " from feature_flag order by sort_order, key", FLAG);
    }

    Optional<FeatureFlag> find(String key) {
        return jdbc.query("select " + FLAG_COLUMNS + " from feature_flag where key = ?", FLAG, key)
                .stream().findFirst();
    }

    /** Serialises concurrent changes: two admins editing at once take turns. */
    void lockAll() {
        jdbc.queryForList("select key from feature_flag for update");
    }

    void setEnabled(String key, boolean enabled, UUID actor, Instant now) {
        jdbc.update("update feature_flag set enabled = ?, updated_by = ?, updated_at = ? where key = ?",
                enabled, actor, java.sql.Timestamp.from(now), key);
    }

    void setRoles(String key, List<String> roles, UUID actor, Instant now) {
        jdbc.update(con -> {
            var ps = con.prepareStatement(
                    "update feature_flag set allowed_roles = ?, updated_by = ?, updated_at = ? where key = ?");
            ps.setArray(1, con.createArrayOf("text", roles.toArray()));
            ps.setObject(2, actor);
            ps.setTimestamp(3, java.sql.Timestamp.from(now));
            ps.setString(4, key);
            return ps;
        });
    }

    // ---- presets

    List<PresetRow> presets() {
        return jdbc.query("select id, name, description, flags::text as flags, created_at from feature_preset "
                + "order by created_at, name", PRESET);
    }

    Optional<PresetRow> preset(UUID id) {
        return jdbc.query("select id, name, description, flags::text as flags, created_at from feature_preset "
                + "where id = ?", PRESET, id).stream().findFirst();
    }

    boolean presetNameTaken(String name) {
        Integer count = jdbc.queryForObject("select count(*) from feature_preset where lower(name) = lower(?)",
                Integer.class, name);
        return count != null && count > 0;
    }

    UUID insertPreset(String name, String description, String flagsJson, UUID actor) {
        return jdbc.queryForObject("insert into feature_preset (name, description, flags, created_by) "
                + "values (?, ?, ?::jsonb, ?) returning id", UUID.class, name, description, flagsJson, actor);
    }

    void deletePreset(UUID id) {
        jdbc.update("delete from feature_preset where id = ?", id);
    }

    // ---- history

    record HistoryRow(UUID id, Instant at, String actor, String action, String targetType, String targetKey,
            String detailsJson) {}

    List<HistoryRow> history(int limit) {
        return jdbc.query("select id, created_at, actor_label, action, target_type, target_key, details::text "
                + "from audit_event where target_type in ('feature', 'feature_preset') "
                + "order by created_at desc, id desc limit ?",
                (rs, i) -> new HistoryRow(rs.getObject(1, UUID.class), rs.getTimestamp(2).toInstant(),
                        rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7)),
                limit);
    }
}
