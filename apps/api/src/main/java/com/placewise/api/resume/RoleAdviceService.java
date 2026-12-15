package com.placewise.api.resume;

import com.placewise.api.common.ApiException;
import com.placewise.api.resume.AiServiceClient.AdviceCategoryCall;
import com.placewise.api.resume.AiServiceClient.AdviceRoleCall;
import com.placewise.api.resume.AiServiceClient.AdviceSkillCall;
import com.placewise.api.resume.AiServiceClient.AdviceSnippetCall;
import com.placewise.api.resume.AiServiceClient.AiUnavailableException;
import com.placewise.api.resume.AiServiceClient.Health;
import com.placewise.api.resume.AiServiceClient.RecommendCall;
import com.placewise.api.resume.AnalysisResult.AnalysisSkill;
import com.placewise.api.resume.ResumeDtos.AnalysisDetail;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

/**
 * AI career advice for one analysis. The analyzer is shown the structured result (skills, evidence
 * sentences, readiness, the classifier's categories) and never the resume text. The last advice is
 * kept so reloading the page does not call the model again; asking for fresh advice counts against
 * the student's daily limit, as does the first request.
 *
 * <p>No database transaction is held open while the model is called: it can take many seconds.
 */
@Service
class RoleAdviceService {

    private static final Duration WINDOW = Duration.ofHours(24);
    private static final int MAX_SKILL_SENTENCES = 5;

    private final ResumeService resumes;
    private final AiServiceClient ai;
    private final RoleAdviceRepository advice;
    private final LlmCallRepository calls;
    private final JsonMapper json;
    private final Clock clock;
    private final int dailyLimit;

    RoleAdviceService(ResumeService resumes, AiServiceClient ai, RoleAdviceRepository advice, LlmCallRepository calls,
            JsonMapper json, Clock clock, @Value("${app.llm.daily-limit:20}") int dailyLimit) {
        this.resumes = resumes;
        this.ai = ai;
        this.advice = advice;
        this.calls = calls;
        this.json = json;
        this.clock = clock;
        this.dailyLimit = dailyLimit;
    }

    RoleAdviceView get(UUID studentId, UUID analysisId) {
        AnalysisDetail detail = resumes.get(studentId, analysisId); // owner check
        return view(studentId, detail, saved(detail));
    }

    /** Returns the saved advice, or asks for new advice when there is none or `refresh` is set. */
    RoleAdviceView generate(UUID studentId, UUID analysisId, boolean refresh) {
        AnalysisDetail detail = resumes.get(studentId, analysisId);
        RoleAdvice current = saved(detail);
        Health health = ai.health();
        if (health == null || !health.llmEnabled()) {
            return view(studentId, detail, current);
        }
        if (current != null && !refresh) {
            return view(studentId, detail, current);
        }
        Instant now = clock.instant();
        List<LlmCall> recent = calls.findByStudentIdAndCreatedAtGreaterThanEqualOrderByCreatedAtAsc(
                studentId, now.minus(WINDOW));
        if (recent.size() >= dailyLimit) {
            Instant lifts = recent.get(recent.size() - dailyLimit).getCreatedAt().plus(WINDOW);
            throw ApiException.tooManyRequests(
                    "You have used today's " + dailyLimit + " AI advice requests. Try again later.",
                    Math.max(1, Duration.between(now, lifts).toSeconds()));
        }
        RoleAdviceResult result;
        try {
            result = ai.recommendRoles(request(detail));
        } catch (AiUnavailableException e) {
            // The page works without advice, so an analyzer problem is a state of the card, not an error.
            return view(studentId, detail, current, new RoleAdviceResult("unavailable", List.of(), 0, 0, null, null));
        }
        if (!"ok".equals(result.status())) {
            // Disabled, unavailable or out of provider quota: nothing is saved and nothing is counted.
            return view(studentId, detail, current, result);
        }
        calls.save(new LlmCall(studentId, now));
        RoleAdvice stored = advice.findById(analysisId).orElse(null);
        if (stored == null) {
            stored = new RoleAdvice(analysisId, write(result), now);
        } else {
            stored.replace(write(result), now);
        }
        return view(studentId, detail, advice.save(stored));
    }

    // ------------------------------------------------------------------ helpers

    /** Saved advice, unless the skills were edited after it was written. */
    private RoleAdvice saved(AnalysisDetail detail) {
        RoleAdvice stored = advice.findById(detail.id()).orElse(null);
        if (stored == null || detail.updatedAt().isAfter(stored.getCreatedAt())) {
            return null;
        }
        return stored;
    }

    private RoleAdviceView view(UUID studentId, AnalysisDetail detail, RoleAdvice stored) {
        return view(studentId, detail, stored, null);
    }

    private RoleAdviceView view(UUID studentId, AnalysisDetail detail, RoleAdvice stored, RoleAdviceResult live) {
        Health health = ai.health();
        boolean enabled = health != null && health.llmEnabled();
        RoleAdviceResult shown = live != null ? live : stored == null ? null : read(stored.getResult());
        Instant at = live != null || stored == null ? null : stored.getCreatedAt();
        int used = calls.findByStudentIdAndCreatedAtGreaterThanEqualOrderByCreatedAtAsc(
                studentId, clock.instant().minus(WINDOW)).size();
        return new RoleAdviceView(enabled, shown, at, Math.max(0, dailyLimit - used), dailyLimit);
    }

    /** The skills that count, with the sentences they were found in; no resume text. */
    private RecommendCall request(AnalysisDetail detail) {
        Map<String, AnalysisSkill> found = detail.result().skills().stream()
                .collect(Collectors.toMap(AnalysisSkill::id, s -> s, (a, b) -> a));
        List<AdviceSkillCall> skills = detail.effective().skills().stream()
                .map(s -> new AdviceSkillCall(s.id(), s.name(), s.strength(), s.grade(), sentences(found.get(s.id()))))
                .toList();
        List<AdviceRoleCall> roles = detail.effective().roles().stream()
                .sorted(Comparator.comparingDouble(AnalysisResult.RoleReadiness::score).reversed())
                .map(r -> new AdviceRoleCall(r.roleId(), r.name(), r.score()))
                .toList();
        var predicted = detail.result().predictedCategory();
        List<AdviceCategoryCall> categories = predicted == null || predicted.categories() == null ? List.of()
                : predicted.categories().stream().map(c -> new AdviceCategoryCall(c.label(), c.probability())).toList();
        List<String> sections = detail.result().sections().stream().map(AnalysisResult.AnalysisSection::name)
                .distinct().toList();
        return new RecommendCall(skills, sections, roles, categories);
    }

    private static List<AdviceSnippetCall> sentences(AnalysisSkill skill) {
        if (skill == null || skill.evidence() == null) {
            return List.of();
        }
        // Several mentions can share a sentence; the analyzer keeps the ones from sections that show
        // what the student has done, and caps the number.
        return skill.evidence().stream()
                .map(e -> new AdviceSnippetCall(e.snippet(), e.section()))
                .distinct().limit(MAX_SKILL_SENTENCES).toList();
    }

    private String write(RoleAdviceResult result) {
        return json.writeValueAsString(result);
    }

    private RoleAdviceResult read(String value) {
        return json.readValue(value, RoleAdviceResult.class);
    }
}
