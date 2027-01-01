package com.placewise.api.coding;

import com.placewise.api.coding.CodingDtos.AdminProblemDetail;
import com.placewise.api.coding.CodingDtos.AdminProblemRow;
import com.placewise.api.coding.CodingDtos.AdminSubmissionRow;
import com.placewise.api.coding.CodingDtos.ProblemRequest;
import com.placewise.api.feature.RequiresFeature;
import com.placewise.api.user.Role;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Writing coding problems, for faculty and admins, and (admins only) removing a student's submission.
 * The two roles are enforced by {@code AccessRules}.
 */
@RestController
@RequiresFeature("coding.authoring")
@Validated
class CodingAuthoringController {

    private final CodingAuthoringService authoring;

    CodingAuthoringController(CodingAuthoringService authoring) {
        this.authoring = authoring;
    }

    @GetMapping("/api/v1/coding/manage/problems")
    List<AdminProblemRow> list(@AuthenticationPrincipal Jwt jwt, Authentication auth) {
        return authoring.list(me(jwt), role(auth));
    }

    @GetMapping("/api/v1/coding/manage/problems/{id}")
    AdminProblemDetail get(@AuthenticationPrincipal Jwt jwt, Authentication auth, @PathVariable UUID id) {
        return authoring.get(me(jwt), role(auth), id);
    }

    @PostMapping("/api/v1/coding/manage/problems")
    @ResponseStatus(HttpStatus.CREATED)
    AdminProblemDetail create(@AuthenticationPrincipal Jwt jwt, Authentication auth,
            @Valid @RequestBody ProblemRequest request) {
        return authoring.create(me(jwt), role(auth), request);
    }

    @PutMapping("/api/v1/coding/manage/problems/{id}")
    AdminProblemDetail update(@AuthenticationPrincipal Jwt jwt, Authentication auth, @PathVariable UUID id,
            @Valid @RequestBody ProblemRequest request) {
        return authoring.update(me(jwt), role(auth), id, request);
    }

    @DeleteMapping("/api/v1/coding/manage/problems/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal Jwt jwt, Authentication auth, @PathVariable UUID id) {
        authoring.delete(me(jwt), role(auth), id);
    }

    @GetMapping("/api/v1/admin/coding/submissions")
    List<AdminSubmissionRow> submissions() {
        return authoring.submissions(200);
    }

    @DeleteMapping("/api/v1/admin/coding/submissions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteSubmission(@PathVariable UUID id) {
        authoring.deleteSubmission(id);
    }

    private static UUID me(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }

    private static Role role(Authentication auth) {
        return auth.getAuthorities().stream().map(a -> a.getAuthority())
                .filter(a -> a.startsWith("ROLE_")).map(a -> Role.valueOf(a.substring(5))).findFirst()
                .orElseThrow();
    }
}
