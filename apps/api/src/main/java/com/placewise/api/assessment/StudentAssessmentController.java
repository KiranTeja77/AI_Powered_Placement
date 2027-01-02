package com.placewise.api.assessment;

import com.placewise.api.assessment.AttemptDtos.AnswerRequest;
import com.placewise.api.assessment.AttemptDtos.AttemptResult;
import com.placewise.api.assessment.AttemptDtos.AttemptView;
import com.placewise.api.assessment.AttemptDtos.ScoreSummary;
import com.placewise.api.assessment.AttemptDtos.StudentAssessment;
import com.placewise.api.assessment.AttemptDtos.StudentAssessmentDetail;
import com.placewise.api.assessment.AttemptDtos.SubmitResult;
import com.placewise.api.assessment.AttemptDtos.TopicProgress;
import com.placewise.api.assessment.ProctoringDtos.EventRequest;
import com.placewise.api.assessment.ProctoringDtos.EventResult;
import com.placewise.api.assessment.ProctoringDtos.Heartbeat;
import com.placewise.api.assessment.ProctoringDtos.MyEvents;
import com.placewise.api.assessment.ProctoringDtos.SessionRequest;
import com.placewise.api.assessment.ProctoringDtos.StartRequest;
import com.placewise.api.common.ApiException;
import com.placewise.api.feature.RequiresFeature;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** A student's tests: list, take, autosave, submit, and (behind their own flag) results and progress. */
@RestController
@RequestMapping("/api/v1/student")
@RequiresFeature("assessments.mock_tests")
@Validated
class StudentAssessmentController {

    private final AttemptService attempts;
    private final ProctoringService proctoring;

    StudentAssessmentController(AttemptService attempts, ProctoringService proctoring) {
        this.attempts = attempts;
        this.proctoring = proctoring;
    }

    @GetMapping("/assessments")
    List<StudentAssessment> list(@AuthenticationPrincipal Jwt jwt) {
        return attempts.list(me(jwt));
    }

    @GetMapping("/assessments/{id}")
    StudentAssessmentDetail detail(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return attempts.detail(me(jwt), id);
    }

    /** Starts an attempt, or returns the open one so a refresh or a second tab resumes it. */
    @PostMapping("/assessments/{id}/attempts")
    @ResponseStatus(HttpStatus.CREATED)
    AttemptView start(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
            @Valid @RequestBody(required = false) StartRequest request) {
        return attempts.start(me(jwt), id, request);
    }

    @GetMapping("/attempts/{attemptId}")
    AttemptView view(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID attemptId) {
        return attempts.view(me(jwt), attemptId);
    }

    @PutMapping("/attempts/{attemptId}/answers/{questionId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void save(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID attemptId, @PathVariable UUID questionId,
            @RequestHeader(value = "X-Session-Id", required = false) UUID session,
            @Valid @RequestBody AnswerRequest request) {
        if (!attempts.save(me(jwt), attemptId, questionId, request, session)) {
            throw new ApiException(HttpStatus.CONFLICT, "attempt_closed",
                    "This attempt is already closed, so the answer was not saved.", Map.of(), null);
        }
    }

    /** Makes this browser tab the one that holds the attempt; another tab that held it is paused. */
    @PutMapping("/attempts/{attemptId}/session")
    Heartbeat claim(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID attemptId,
            @Valid @RequestBody SessionRequest request) {
        return proctoring.claim(me(jwt), attemptId, request.sessionId());
    }

    /** Every few seconds: is this tab still the one, how much time is left, how many warnings. */
    @PostMapping("/attempts/{attemptId}/heartbeat")
    Heartbeat heartbeat(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID attemptId,
            @Valid @RequestBody SessionRequest request) {
        return proctoring.heartbeat(me(jwt), attemptId, request.sessionId());
    }

    /** Reports something the browser noticed: a type, a question number, never content. */
    @PostMapping("/attempts/{attemptId}/events")
    @RequiresFeature("proctoring.monitoring")
    EventResult event(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID attemptId,
            @RequestHeader(value = "X-Session-Id", required = false) UUID session,
            @Valid @RequestBody EventRequest request) {
        return proctoring.record(me(jwt), attemptId, session, request);
    }

    /** The student's own events, once the attempt is over. */
    @GetMapping("/attempts/{attemptId}/events")
    @RequiresFeature("proctoring.monitoring")
    MyEvents myEvents(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID attemptId) {
        return proctoring.mine(me(jwt), attemptId);
    }

    @PostMapping("/attempts/{attemptId}/submit")
    SubmitResult submit(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID attemptId) {
        return attempts.submit(me(jwt), attemptId);
    }

    @GetMapping("/attempts/{attemptId}/result")
    @RequiresFeature("assessments.results")
    AttemptResult result(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID attemptId) {
        return attempts.result(me(jwt), attemptId);
    }

    @GetMapping("/progress/topics")
    @RequiresFeature("assessments.results")
    List<TopicProgress> progress(@AuthenticationPrincipal Jwt jwt) {
        return attempts.progress(me(jwt));
    }

    @GetMapping("/scores")
    @RequiresFeature("assessments.results")
    List<ScoreSummary> scores(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "5") @Min(1) @Max(50) int limit) {
        return attempts.scores(me(jwt), limit);
    }

    private static UUID me(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }
}
