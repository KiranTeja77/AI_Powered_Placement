package com.placewise.api.assessment;

import com.placewise.api.assessment.ProctoringDtos.Exemption;
import com.placewise.api.assessment.ProctoringDtos.ExemptionRequest;
import com.placewise.api.assessment.ProctoringDtos.ProctorAttemptDetail;
import com.placewise.api.assessment.ProctoringDtos.ProctorAttemptRow;
import com.placewise.api.assessment.ProctoringDtos.ReviewRequest;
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
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** A teacher's view of the integrity of their tests. Events are signals for review, not proof. */
@RestController
@RequestMapping("/api/v1/faculty")
@RequiresFeature("proctoring.monitoring")
class FacultyProctoringController {

    private final ProctoringService proctoring;

    FacultyProctoringController(ProctoringService proctoring) {
        this.proctoring = proctoring;
    }

    @GetMapping("/assessments/{id}/exemptions")
    List<Exemption> exemptions(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return proctoring.exemptions(me(jwt), id);
    }

    @PutMapping("/assessments/{id}/exemptions")
    Exemption exempt(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
            @Valid @RequestBody ExemptionRequest request) {
        return proctoring.exempt(me(jwt), id, request);
    }

    @DeleteMapping("/assessments/{id}/exemptions/{studentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void removeExemption(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID studentId) {
        proctoring.removeExemption(me(jwt), id, studentId);
    }

    @GetMapping("/proctoring/attempts")
    @RequiresFeature("proctoring.review")
    List<ProctorAttemptRow> attempts(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) UUID assessmentId) {
        return proctoring.attemptsOf(me(jwt), assessmentId);
    }

    @GetMapping("/proctoring/attempts/{attemptId}")
    @RequiresFeature("proctoring.review")
    ProctorAttemptDetail detail(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID attemptId) {
        return proctoring.detail(me(jwt), attemptId);
    }

    @PutMapping("/proctoring/attempts/{attemptId}/review")
    @RequiresFeature("proctoring.review")
    ProctorAttemptDetail review(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID attemptId,
            @Valid @RequestBody ReviewRequest request) {
        return proctoring.review(me(jwt), attemptId, request);
    }

    private static UUID me(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }
}
