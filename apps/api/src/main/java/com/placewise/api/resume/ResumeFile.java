package com.placewise.api.resume;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.UuidGenerator;

/** Who owns an uploaded file and how it was read. The bytes are in the {@link StorageService}. */
@Entity
@Table(name = "resume_file")
class ResumeFile {

    @Id
    @UuidGenerator(style = UuidGenerator.Style.VERSION_7)
    private UUID id;

    @Column(name = "student_id", updatable = false)
    private UUID studentId;

    @Column(name = "storage_key", updatable = false)
    private String storageKey;

    @Column(name = "original_name", updatable = false)
    private String originalName;

    @Column(name = "content_type", updatable = false)
    private String contentType;

    @Column(name = "size_bytes", updatable = false)
    private long sizeBytes;

    @Column(name = "extract_method", updatable = false)
    private String extractMethod;

    @Column(name = "page_count", updatable = false)
    private int pageCount;

    @Column(name = "ocr_confidence", precision = 4, scale = 1, updatable = false)
    private BigDecimal ocrConfidence;

    @Column(name = "created_at", updatable = false)
    private Instant createdAt;

    protected ResumeFile() {}

    ResumeFile(UUID studentId, String storageKey, String originalName, String contentType, long sizeBytes,
            String extractMethod, int pageCount, BigDecimal ocrConfidence, Instant createdAt) {
        this.studentId = studentId;
        this.storageKey = storageKey;
        this.originalName = originalName;
        this.contentType = contentType;
        this.sizeBytes = sizeBytes;
        this.extractMethod = extractMethod;
        this.pageCount = pageCount;
        this.ocrConfidence = ocrConfidence;
        this.createdAt = createdAt;
    }

    UUID getId() {
        return id;
    }

    UUID getStudentId() {
        return studentId;
    }

    String getStorageKey() {
        return storageKey;
    }

    String getOriginalName() {
        return originalName;
    }

    String getContentType() {
        return contentType;
    }

    long getSizeBytes() {
        return sizeBytes;
    }

    String getExtractMethod() {
        return extractMethod;
    }

    int getPageCount() {
        return pageCount;
    }

    BigDecimal getOcrConfidence() {
        return ocrConfidence;
    }

    Instant getCreatedAt() {
        return createdAt;
    }
}
