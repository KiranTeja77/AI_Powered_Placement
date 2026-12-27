package com.placewise.api.resume;

import com.placewise.api.common.ApiException;
import com.placewise.api.common.AppProperties;
import com.placewise.api.resume.AiServiceClient.AiUnavailableException;
import com.placewise.api.resume.AiServiceClient.ExtractRejectedException;
import com.placewise.api.resume.ResumeDtos.SourceFile;
import com.placewise.api.resume.ResumeDtos.UploadedFile;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Uploaded resume files: the analyzer reads the file, the storage service keeps it, and a row says
 * who owns it. Only the owner can read, download or delete a file; anyone else gets 404.
 */
@Service
class ResumeFileService {

    static final long MAX_BYTES = 5L * 1024 * 1024;
    private static final Logger log = LoggerFactory.getLogger(ResumeFileService.class);

    private final ResumeFileRepository files;
    private final StorageService storage;
    private final AiServiceClient ai;
    private final AppProperties props;
    private final Clock clock;

    ResumeFileService(ResumeFileRepository files, StorageService storage, AiServiceClient ai, AppProperties props,
            Clock clock) {
        this.files = files;
        this.storage = storage;
        this.ai = ai;
        this.props = props;
        this.clock = clock;
    }

    /** Reads the file with the analyzer and keeps it. Nothing is kept when the file is refused. */
    UploadedFile upload(UUID studentId, String originalName, byte[] content) {
        if (content.length == 0) {
            throw ApiException.invalid("Some fields are not valid.", Map.of("file", "The file is empty"));
        }
        if (content.length > MAX_BYTES) {
            throw tooLarge();
        }
        int limit = props.upload().maxFilesPerStudent();
        if (files.countByStudentId(studentId) >= limit) {
            throw new ApiException(HttpStatus.CONFLICT, "file_limit",
                    "You can keep " + limit + " uploaded files. Delete an older one first.", null, null);
        }

        ExtractionResult extraction;
        try {
            extraction = ai.extract(content);
        } catch (ExtractRejectedException e) {
            throw new ApiException(HttpStatus.valueOf(e.status()), e.code(), e.getMessage(), null, null);
        } catch (AiUnavailableException e) {
            throw ApiException.unavailable("extraction_unavailable",
                    "Reading files is temporarily unavailable. Paste the text instead, or try again shortly.", 30);
        }

        String key = storage.store(studentId, content);
        try {
            ResumeFile saved = files.save(new ResumeFile(studentId, key, safeName(originalName),
                    contentType(extraction.fileType()), content.length, extraction.method(),
                    extraction.pageCount(), confidence(extraction.ocrConfidence()), clock.instant()));
            return new UploadedFile(view(saved), extraction);
        } catch (RuntimeException e) {
            deleteQuietly(key);
            throw e;
        }
    }

    SourceFile get(UUID studentId, UUID id) {
        return view(owned(studentId, id));
    }

    /** The original bytes, for the owner to download again. */
    Download download(UUID studentId, UUID id) {
        ResumeFile file = owned(studentId, id);
        try {
            return new Download(file.getOriginalName(), file.getContentType(), storage.read(file.getStorageKey()));
        } catch (StorageService.StorageException e) {
            throw ApiException.notFound("File not found");
        }
    }

    /** Removes the file and its row. Analyses made from it keep their text and lose the link. */
    void delete(UUID studentId, UUID id) {
        ResumeFile file = owned(studentId, id);
        files.delete(file);
        files.flush();
        deleteQuietly(file.getStorageKey());
    }

    /**
     * Removes files uploaded before the cutoff that no analysis was made from, bytes and row. Returns how
     * many were removed. A file whose analysis was deleted later counts as unused, since nothing links to
     * it and the student has no way to reach it.
     */
    int purgeUnused(Instant cutoff) {
        List<ResumeFile> unused = files.findUnusedBefore(cutoff);
        for (ResumeFile file : unused) {
            files.delete(file);
            files.flush();
            deleteQuietly(file.getStorageKey());
        }
        return unused.size();
    }

    /** The file if it belongs to the student; used when an analysis is made from an upload. */
    ResumeFile requireOwned(UUID studentId, UUID id) {
        return owned(studentId, id);
    }

    /** The file's details, or null when it has been deleted. */
    SourceFile find(UUID studentId, UUID id) {
        return files.findByIdAndStudentId(id, studentId).map(this::view).orElse(null);
    }

    SourceFile view(ResumeFile f) {
        return new SourceFile(f.getId(), f.getOriginalName(), f.getContentType(), f.getSizeBytes(),
                f.getExtractMethod(), f.getPageCount(),
                f.getOcrConfidence() == null ? null : f.getOcrConfidence().doubleValue(), f.getCreatedAt());
    }

    record Download(String name, String contentType, byte[] content) {}

    private ResumeFile owned(UUID studentId, UUID id) {
        return files.findByIdAndStudentId(id, studentId).orElseThrow(() -> ApiException.notFound("File not found"));
    }

    private void deleteQuietly(String key) {
        try {
            storage.delete(key);
        } catch (StorageService.StorageException e) {
            // The row is already gone, so the student cannot reach the file. Only the type is logged.
            log.warn("A stored resume file could not be removed: {}", e.getClass().getSimpleName());
        }
    }

    private static ApiException tooLarge() {
        return new ApiException(HttpStatus.CONTENT_TOO_LARGE, "too_large", "The file is larger than 5 MB.", null, null);
    }

    static ApiException tooLargeUpload() {
        return tooLarge();
    }

    private static BigDecimal confidence(Double value) {
        return value == null ? null : BigDecimal.valueOf(value).setScale(1, RoundingMode.HALF_UP);
    }

    /** The last path segment, without control characters, at most 255 characters. */
    static String safeName(String name) {
        String base = name == null ? "" : name.replace('\\', '/');
        base = base.substring(base.lastIndexOf('/') + 1).replaceAll("\\p{Cntrl}", "").strip();
        if (base.isEmpty()) {
            return "resume";
        }
        return base.length() > 255 ? base.substring(0, 255) : base;
    }

    static String contentType(String fileType) {
        return switch (fileType) {
            case "pdf" -> "application/pdf";
            case "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            case "png" -> "image/png";
            case "jpeg" -> "image/jpeg";
            case "webp" -> "image/webp";
            default -> "application/octet-stream";
        };
    }
}
