package com.placewise.api.resume;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** The last career advice generated for an analysis. */
@Entity
@Table(name = "role_advice")
class RoleAdvice {

    @Id
    @Column(name = "analysis_id")
    private UUID analysisId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private String result;

    @Column(name = "created_at")
    private Instant createdAt;

    protected RoleAdvice() {}

    RoleAdvice(UUID analysisId, String result, Instant now) {
        this.analysisId = analysisId;
        this.result = result;
        this.createdAt = now;
    }

    void replace(String result, Instant now) {
        this.result = result;
        this.createdAt = now;
    }

    UUID getAnalysisId() {
        return analysisId;
    }

    String getResult() {
        return result;
    }

    Instant getCreatedAt() {
        return createdAt;
    }
}
