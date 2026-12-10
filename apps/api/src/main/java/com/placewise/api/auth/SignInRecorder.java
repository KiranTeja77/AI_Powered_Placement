package com.placewise.api.auth;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Writes one row to {@code sign_in_event} per successful sign-in: who and when, nothing else. */
@Component
class SignInRecorder {

    private final JdbcTemplate jdbc;

    SignInRecorder(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    void record(UUID userId, Instant at) {
        jdbc.update("INSERT INTO sign_in_event (user_id, signed_in_at) VALUES (?, ?)",
                userId, Timestamp.from(at));
    }
}
