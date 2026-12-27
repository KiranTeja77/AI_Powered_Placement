package com.placewise.api.resume;

import com.placewise.api.resume.ResumeDtos.AnalysisDetail;
import com.placewise.api.resume.ResumeDtos.AnalysisSummary;
import com.placewise.api.resume.ResumeDtos.AnalyzeRequest;
import com.placewise.api.resume.ResumeDtos.JdMatchDetail;
import com.placewise.api.resume.ResumeDtos.JdMatchRequest;
import com.placewise.api.resume.ResumeDtos.JdMatchSummary;
import com.placewise.api.common.PageResponse;
import com.placewise.api.feature.RequiresFeature;
import com.placewise.api.resume.ResumeDtos.UpdateSkillsRequest;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Students analyse their own resume text and review their own past analyses. */
@RestController
@RequestMapping("/api/v1/resumes")
@RequiresFeature("resume.analyzer")
class ResumeController {

    private final ResumeService resumes;
    private final RoleAdviceService roleAdvice;

    ResumeController(ResumeService resumes, RoleAdviceService roleAdvice) {
        this.resumes = resumes;
        this.roleAdvice = roleAdvice;
    }

    @PostMapping("/analyze")
    @ResponseStatus(HttpStatus.CREATED)
    AnalysisDetail analyze(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody AnalyzeRequest request) {
        return resumes.analyze(studentId(jwt), request);
    }

    /** The signed-in student's analyses, newest first. */
    @GetMapping("/analyses")
    PageResponse<AnalysisSummary> list(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
        return resumes.list(studentId(jwt), page, size);
    }

    @GetMapping("/analyses/{id}")
    AnalysisDetail get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return resumes.get(studentId(jwt), id);
    }

    /** Confirm possible matches, remove skills or add skills; the readiness is recomputed. */
    @PatchMapping("/analyses/{id}/skills")
    AnalysisDetail updateSkills(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
            @Valid @RequestBody UpdateSkillsRequest request) {
        return resumes.updateSkills(studentId(jwt), id, request);
    }

    /** Permanently deletes the analysis and the resume text stored with it. */
    @DeleteMapping("/analyses/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        resumes.delete(studentId(jwt), id);
    }

    /** Compares a pasted job description with this analysis; the result is saved in its history. */
    @RequiresFeature("resume.jd_match")
    @PostMapping("/analyses/{id}/jd-matches")
    @ResponseStatus(HttpStatus.CREATED)
    JdMatchDetail matchJobDescription(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
            @Valid @RequestBody JdMatchRequest request) {
        return resumes.matchJobDescription(studentId(jwt), id, request.text());
    }

    @RequiresFeature("resume.jd_match")
    @GetMapping("/analyses/{id}/jd-matches")
    List<JdMatchSummary> jdMatches(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return resumes.jdMatches(studentId(jwt), id);
    }

    @RequiresFeature("resume.jd_match")
    @GetMapping("/analyses/{id}/jd-matches/{matchId}")
    JdMatchDetail jdMatch(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID matchId) {
        return resumes.jdMatch(studentId(jwt), id, matchId);
    }

    @RequiresFeature("resume.jd_match")
    @DeleteMapping("/analyses/{id}/jd-matches/{matchId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteJdMatch(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID matchId) {
        resumes.deleteJdMatch(studentId(jwt), id, matchId);
    }

    /** The saved AI career advice for an analysis, and whether advice is available. Never calls the model. */
    @RequiresFeature("resume.ai_advice")
    @GetMapping("/analyses/{id}/role-advice")
    RoleAdviceView roleAdvice(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return roleAdvice.get(studentId(jwt), id);
    }

    /**
     * Returns the saved advice, or generates it when there is none. With refresh it always asks for
     * new advice. Generating counts toward the student's daily limit.
     */
    @RequiresFeature("resume.ai_advice")
    @PostMapping("/analyses/{id}/role-advice")
    RoleAdviceView generateRoleAdvice(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
            @RequestParam(defaultValue = "false") boolean refresh) {
        return roleAdvice.generate(studentId(jwt), id, refresh);
    }

    private static UUID studentId(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }
}
