package com.placewise.api.assessment;

import com.placewise.api.assessment.AssessmentDtos.AssessmentDetail;
import com.placewise.api.assessment.AssessmentDtos.AssessmentRequest;
import com.placewise.api.assessment.AssessmentDtos.AssessmentRow;
import com.placewise.api.assessment.AssessmentDtos.AttemptRow;
import com.placewise.api.assessment.AssessmentDtos.MarksRequest;
import com.placewise.api.assessment.AssessmentDtos.PendingAnswer;
import com.placewise.api.feature.RequiresFeature;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Tests a teacher builds, publishes and marks. A teacher reaches only their own. */
@RestController
@RequestMapping("/api/v1/faculty")
@RequiresFeature("assessments.mock_tests")
class FacultyAssessmentController {

    private final AssessmentService assessments;

    FacultyAssessmentController(AssessmentService assessments) {
        this.assessments = assessments;
    }

    @GetMapping("/assessments")
    List<AssessmentRow> list(@AuthenticationPrincipal Jwt jwt) {
        return assessments.list(me(jwt));
    }

    @GetMapping("/assessments/{id}")
    AssessmentDetail get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return assessments.get(me(jwt), id);
    }

    @PostMapping("/assessments")
    @ResponseStatus(HttpStatus.CREATED)
    AssessmentDetail create(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody AssessmentRequest request) {
        return assessments.create(me(jwt), request);
    }

    @PutMapping("/assessments/{id}")
    AssessmentDetail update(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
            @Valid @RequestBody AssessmentRequest request) {
        return assessments.update(me(jwt), id, request);
    }

    @PostMapping("/assessments/{id}/publish")
    AssessmentDetail publish(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return assessments.publish(me(jwt), id);
    }

    @PostMapping("/assessments/{id}/unpublish")
    AssessmentDetail unpublish(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return assessments.unpublish(me(jwt), id);
    }

    @DeleteMapping("/assessments/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        assessments.delete(me(jwt), id);
    }

    @GetMapping("/assessments/{id}/attempts")
    List<AttemptRow> attempts(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return assessments.attemptsOf(me(jwt), id);
    }

    @GetMapping("/assessments/{id}/pending-marking")
    List<PendingAnswer> pending(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return assessments.pending(me(jwt), id);
    }

    @PutMapping("/attempts/{attemptId}/answers/{questionId}/marks")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void mark(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID attemptId, @PathVariable UUID questionId,
            @Valid @RequestBody MarksRequest request) {
        assessments.mark(me(jwt), attemptId, questionId, request.awarded());
    }

    private static UUID me(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }
}
