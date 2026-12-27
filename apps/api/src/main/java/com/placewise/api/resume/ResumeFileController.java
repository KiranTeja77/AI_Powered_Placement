package com.placewise.api.resume;

import com.placewise.api.common.ApiException;
import com.placewise.api.feature.RequiresFeature;
import com.placewise.api.resume.ResumeDtos.SourceFile;
import com.placewise.api.resume.ResumeDtos.UploadedFile;
import java.io.IOException;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Upload a resume file (PDF, Word or image), read it back, download it again or delete it. */
@RestController
@RequestMapping("/api/v1/resumes/files")
@RequiresFeature("resume.upload")
class ResumeFileController {

    private final ResumeFileService files;

    ResumeFileController(ResumeFileService files) {
        this.files = files;
    }

    /** Reads the file and returns its text for the student to review. The text is not stored. */
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    UploadedFile upload(@AuthenticationPrincipal Jwt jwt, @RequestParam("file") MultipartFile file) {
        if (file.getSize() > ResumeFileService.MAX_BYTES) {
            throw ResumeFileService.tooLargeUpload();
        }
        byte[] content;
        try {
            content = file.getBytes();
        } catch (IOException e) {
            throw ApiException.invalid("Some fields are not valid.", Map.of("file", "The file could not be read"));
        }
        return files.upload(studentId(jwt), file.getOriginalFilename(), content);
    }

    @GetMapping("/{id}")
    SourceFile get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return files.get(studentId(jwt), id);
    }

    @GetMapping("/{id}/download")
    ResponseEntity<byte[]> download(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        ResumeFileService.Download d = files.download(studentId(jwt), id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(d.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(d.name(), java.nio.charset.StandardCharsets.UTF_8)
                                .build().toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(d.content());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        files.delete(studentId(jwt), id);
    }

    private static UUID studentId(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }
}
