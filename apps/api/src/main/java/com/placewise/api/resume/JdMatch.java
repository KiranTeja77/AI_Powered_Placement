package com.placewise.api.resume;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UuidGenerator;
import org.hibernate.type.SqlTypes;

/** One job description compared with one analysis. Immutable once saved. */
@Entity
@Table(name = "jd_match")
class JdMatch {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "analysis_id", updatable = false)
    private UUID analysisId;

    @Column(name = "jd_text", updatable = false)
    private String jdText;

    @Column(name = "match_percent", precision = 5, scale = 1, updatable = false)
    private BigDecimal matchPercent;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb", updatable = false)
    private String result;

    @Column(name = "created_at", updatable = false)
    private Instant createdAt;

    protected JdMatch() {}

    JdMatch(UUID analysisId, String jdText, BigDecimal matchPercent, String result, Instant now) {
        this.analysisId = analysisId;
        this.jdText = jdText;
        this.matchPercent = matchPercent;
        this.result = result;
        this.createdAt = now;
    }

    UUID getId() {
        return id;
    }

    UUID getAnalysisId() {
        return analysisId;
    }

    String getJdText() {
        return jdText;
    }

    BigDecimal getMatchPercent() {
        return matchPercent;
    }

    String getResult() {
        return result;
    }

    Instant getCreatedAt() {
        return createdAt;
    }
}
