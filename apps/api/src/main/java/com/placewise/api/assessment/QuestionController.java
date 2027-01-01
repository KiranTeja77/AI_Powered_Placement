package com.placewise.api.assessment;

import com.placewise.api.assessment.QuestionDtos.QuestionDetail;
import com.placewise.api.assessment.QuestionDtos.QuestionRequest;
import com.placewise.api.assessment.QuestionDtos.QuestionRow;
import com.placewise.api.common.PageResponse;
import com.placewise.api.feature.RequiresFeature;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** The shared question bank. Faculty only (see {@code AccessRules}). */
@RestController
@RequestMapping("/api/v1/faculty/questions")
@RequiresFeature("assessments.question_bank")
@Validated
class QuestionController {

    private final QuestionService questions;

    QuestionController(QuestionService questions) {
        this.questions = questions;
    }

    @GetMapping
    PageResponse<QuestionRow> list(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size,
            @RequestParam(required = false) String search, @RequestParam(required = false) String topic,
            @RequestParam(required = false) UUID departmentId, @RequestParam(required = false) String difficulty,
            @RequestParam(required = false) String type, @RequestParam(required = false) String status,
            @RequestParam(required = false) String source) {
        return questions.list(UUID.fromString(jwt.getSubject()), page, size, search, topic, departmentId, difficulty,
                type, status, source);
    }

    @GetMapping("/{id}")
    QuestionDetail get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return questions.get(UUID.fromString(jwt.getSubject()), id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    QuestionDetail create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody QuestionRequest request) {
        return questions.create(UUID.fromString(jwt.getSubject()), request);
    }

    @PutMapping("/{id}")
    QuestionDetail update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
            @Valid @RequestBody QuestionRequest request) {
        return questions.update(UUID.fromString(jwt.getSubject()), id, request);
    }

    @PostMapping("/{id}/retire")
    QuestionDetail retire(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return questions.retire(UUID.fromString(jwt.getSubject()), id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        questions.delete(UUID.fromString(jwt.getSubject()), id);
    }
}
