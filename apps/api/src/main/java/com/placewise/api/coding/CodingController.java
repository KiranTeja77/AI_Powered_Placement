package com.placewise.api.coding;

import com.placewise.api.coding.CodingDtos.CodingStats;
import com.placewise.api.coding.CodingDtos.ProblemDetail;
import com.placewise.api.coding.CodingDtos.ProblemList;
import com.placewise.api.coding.CodingDtos.RunRequest;
import com.placewise.api.coding.CodingDtos.RunResponse;
import com.placewise.api.coding.CodingDtos.SubmissionDetail;
import com.placewise.api.coding.CodingDtos.SubmissionRow;
import com.placewise.api.coding.CodingDtos.SubmitResponse;
import com.placewise.api.feature.RequiresFeature;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** A student's coding practice. Students only (see {@code AccessRules}). */
@RestController
@RequestMapping("/api/v1/student/coding")
@RequiresFeature("coding.practice")
@Validated
class CodingController {

    private final CodingService coding;

    CodingController(CodingService coding) {
        this.coding = coding;
    }

    @GetMapping("/problems")
    ProblemList list(@AuthenticationPrincipal Jwt jwt, @RequestParam(required = false) String difficulty,
            @RequestParam(required = false) String topic, @RequestParam(required = false) String solved,
            @RequestParam(required = false) String search) {
        return coding.list(me(jwt), difficulty, topic, solved, search);
    }

    @GetMapping("/problems/{id}")
    ProblemDetail detail(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return coding.detail(me(jwt), id);
    }

    /** Runs against the sample tests only. Nothing is saved. */
    @PostMapping("/problems/{id}/run")
    RunResponse run(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody RunRequest request) {
        return coding.run(me(jwt), id, request);
    }

    /** Runs against every test and saves the result. */
    @PostMapping("/problems/{id}/submit")
    @ResponseStatus(HttpStatus.CREATED)
    SubmitResponse submit(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
            @Valid @RequestBody RunRequest request) {
        return coding.submit(me(jwt), id, request);
    }

    @GetMapping("/problems/{id}/submissions")
    List<SubmissionRow> history(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return coding.history(me(jwt), id);
    }

    @GetMapping("/submissions/{id}")
    SubmissionDetail submission(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return coding.submission(me(jwt), id);
    }

    @GetMapping("/stats")
    CodingStats stats(@AuthenticationPrincipal Jwt jwt) {
        return coding.stats(me(jwt));
    }

    private static UUID me(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }
}
