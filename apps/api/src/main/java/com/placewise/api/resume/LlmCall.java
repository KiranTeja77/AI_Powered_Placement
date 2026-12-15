package com.placewise.api.resume;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

/** One successful call to the language model for a student. Holds no text. */
@Entity
@Table(name = "llm_call")
class LlmCall {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "student_id", updatable = false)
    private UUID studentId;

    @Column(name = "created_at", updatable = false)
    private Instant createdAt;

    protected LlmCall() {}

    LlmCall(UUID studentId, Instant now) {
        this.studentId = studentId;
        this.createdAt = now;
    }

    Instant getCreatedAt() {
        return createdAt;
    }
}
