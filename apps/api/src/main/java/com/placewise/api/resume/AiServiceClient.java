package com.placewise.api.resume;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.placewise.api.common.AppProperties;
import com.placewise.api.resume.AnalysisResult.RoleReadiness;
import java.net.http.HttpClient;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.json.JsonMapper;

/**
 * Calls the internal resume-analysis service over HTTP with a hard time limit.
 *
 * <p>The service speaks snake_case; the API speaks camelCase, so responses are read with a
 * snake_case mapper into the same records the API serves. The resume text is only ever sent as the
 * request body: it is not logged, and neither are error messages, which could contain it.
 */
@Component
public class AiServiceClient {

    /** Thrown when the analyzer cannot be reached, is too slow or answers with an error. */
    public static class AiUnavailableException extends RuntimeException {
        public AiUnavailableException(String reason, Throwable cause) {
            super(reason, cause);
        }
    }

    /** The analyzer answered, but refused the request (for example edits that do not fit). */
    public static class AiRejectedException extends RuntimeException {
        public AiRejectedException(Throwable cause) {
            super("The analyzer rejected the request", cause);
        }
    }

    private static final Logger log = LoggerFactory.getLogger(AiServiceClient.class);

    private final RestClient client;
    /** Same service, longer read time: reading a scanned file with OCR is slow. */
    private final RestClient extractClient;
    private final JsonMapper snakeCase;

    AiServiceClient(AppProperties props, JsonMapper json) {
        this.client = restClient(props.ai().baseUrl(), props.ai().timeout());
        this.extractClient = restClient(props.ai().baseUrl(), props.upload().extractTimeout());
        this.snakeCase = json.rebuild()
                .propertyNamingStrategy(PropertyNamingStrategies.SNAKE_CASE)
                .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                .build();
    }

    private static RestClient restClient(String baseUrl, java.time.Duration timeout) {
        // HTTP/1.1 only: the JDK client otherwise tries an HTTP/2 upgrade on plain connections, which
        // the Python server (uvicorn) does not support and answers by mishandling the request.
        HttpClient http = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(timeout)
                .build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(timeout);
        return RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .defaultHeader("Accept", MediaType.APPLICATION_JSON_VALUE)
                .build();
    }

    private static final java.time.Duration BACKOFF = java.time.Duration.ofSeconds(15);
    private volatile java.time.Instant unreadableUntil = java.time.Instant.MIN;

    /** What the analyzer reports about itself: its engine version and whether career advice is available. */
    public record Health(String engineVersion, boolean llmEnabled) {}

    /**
     * The analyzer's health, or null when it cannot be read. After a failure it is not asked again
     * for a few seconds, so a slow or stopped analyzer cannot stall every page view.
     */
    public Health health() {
        if (java.time.Instant.now().isBefore(unreadableUntil)) {
            return null;
        }
        try {
            String body = client.get().uri("/health").retrieve().body(String.class);
            if (body == null) {
                return null;
            }
            var tree = snakeCase.readTree(body);
            var version = tree.get("engine_version");
            var llm = tree.get("llm_enabled");
            return new Health(version == null || version.isNull() ? null : version.asString(),
                    llm != null && llm.asBoolean(false));
        } catch (RuntimeException e) {
            unreadableUntil = java.time.Instant.now().plus(BACKOFF);
            return null;
        }
    }

    /** The analyzer's current engine version, or null when it cannot be read. */
    public String engineVersion() {
        Health health = health();
        return health == null ? null : health.engineVersion();
    }

    /** Forgets an earlier failure to read the version (used by tests that stop the analyzer). */
    void forgetUnreadable() {
        unreadableUntil = java.time.Instant.MIN;
    }

    /** The analyzer refused a file (type, size, pages, password). The message is a fixed sentence. */
    public static class ExtractRejectedException extends RuntimeException {
        private final int status;
        private final String code;

        public ExtractRejectedException(int status, String code, String message) {
            super(message);
            this.status = status;
            this.code = code;
        }

        public int status() {
            return status;
        }

        public String code() {
            return code;
        }
    }

    /**
     * Sends an uploaded file to the analyzer to be read (text layer, Word, or OCR). The file is the
     * request body; it is not logged, and the analyzer keeps nothing.
     */
    public ExtractionResult extract(byte[] content) {
        try {
            String body = extractClient.post().uri("/extract").contentType(MediaType.APPLICATION_OCTET_STREAM)
                    .body(content).retrieve().body(String.class);
            if (body == null || body.isBlank()) {
                throw new AiUnavailableException("The analyzer returned an empty answer", null);
            }
            return parse(body, ExtractionResult.class);
        } catch (AiUnavailableException e) {
            throw e;
        } catch (RestClientResponseException e) {
            int status = e.getStatusCode().value();
            if (status == 413 || status == 415 || status == 422) {
                throw rejected(status, e.getResponseBodyAsString());
            }
            log.warn("Resume analyzer call to /extract failed with status {}", status);
            throw new AiUnavailableException("The analyzer could not read the file", e);
        } catch (RuntimeException e) {
            log.warn("Resume analyzer call to /extract failed: {}", e.getClass().getSimpleName());
            throw new AiUnavailableException("The analyzer could not be reached or answered with an error", e);
        }
    }

    private ExtractRejectedException rejected(int status, String body) {
        String code = "file_rejected";
        String message = "This file could not be used.";
        try {
            var tree = snakeCase.readTree(body);
            if (tree.get("code") != null && tree.get("code").isString()) {
                code = tree.get("code").asString();
            }
            if (tree.get("message") != null && tree.get("message").isString()) {
                message = tree.get("message").asString();
            }
        } catch (RuntimeException ignored) {
            // Keep the generic answer.
        }
        return new ExtractRejectedException(status, code, message);
    }

    public AnalysisResult analyze(String text, List<String> targetRoles) {
        String body = post("/analyze", new AnalyzeCall(text, targetRoles));
        return parse(body, AnalysisResult.class);
    }

    /** Compares a job description with the skills that count for one analysis. */
    public JdMatchResult jdMatch(String jdText, List<ResumeDtos.EffectiveSkill> skills, String resumeText) {
        String body = post("/jd-match", new JdMatchCall(jdText,
                skills.stream().map(s -> new SkillStrengthCall(s.id(), s.strength())).toList(), resumeText));
        return parse(body, JdMatchResult.class);
    }

    /**
     * Asks the analyzer for career recommendations from the structured analysis. Only skill ids,
     * strengths and evidence sentences go out: never the resume text.
     */
    public RoleAdviceResult recommendRoles(RecommendCall call) {
        return parse(post("/recommend-roles", call), RoleAdviceResult.class);
    }

    public record AdviceSkillCall(
            @JsonProperty("id") String id,
            @JsonProperty("name") String name,
            @JsonProperty("strength") double strength,
            @JsonProperty("grade") String grade,
            @JsonProperty("snippets") List<AdviceSnippetCall> snippets) {}

    /** A sentence of the resume and the section it was in. */
    public record AdviceSnippetCall(
            @JsonProperty("text") String text, @JsonProperty("section") String section) {}

    public record AdviceRoleCall(
            @JsonProperty("role_id") String roleId,
            @JsonProperty("name") String name,
            @JsonProperty("score") double score) {}

    public record AdviceCategoryCall(
            @JsonProperty("label") String label, @JsonProperty("probability") double probability) {}

    /** The request body of /recommend-roles. Its toString prints counts, never evidence sentences. */
    public record RecommendCall(
            @JsonProperty("skills") List<AdviceSkillCall> skills,
            @JsonProperty("sections") List<String> sections,
            @JsonProperty("best_fit") List<AdviceRoleCall> bestFit,
            @JsonProperty("categories") List<AdviceCategoryCall> categories) {
        @Override
        public String toString() {
            return "RecommendCall[skills=" + skills.size() + ", roles=" + bestFit.size() + "]";
        }
    }

    /**
     * Asks the analyzer for a short summary and a tip per week. Only the plan goes out: task ids,
     * weeks, kinds and skill, problem and test names. Never a resume, and nothing about the student.
     */
    public RoadmapNotesResult roadmapNotes(NotesCall call) {
        return parse(post("/roadmap-notes", call), RoadmapNotesResult.class);
    }

    public record NotesTaskCall(
            @JsonProperty("id") String id,
            @JsonProperty("week") int week,
            @JsonProperty("kind") String kind,
            @JsonProperty("title") String title,
            @JsonProperty("skill_id") String skillId) {}

    /** The request body of /roadmap-notes. Its toString prints a count, never task titles. */
    public record NotesCall(
            @JsonProperty("tasks") List<NotesTaskCall> tasks, @JsonProperty("weekly_hours") int weeklyHours) {
        @Override
        public String toString() {
            return "NotesCall[tasks=" + tasks.size() + "]";
        }
    }

    public record WeekTipResult(int week, String tip) {}

    /** status is ok, disabled, unavailable or rate_limited (the provider's own limit). */
    public record RoadmapNotesResult(String status, String summary, List<WeekTipResult> weekTips, int dropped) {}

    /** The student's corrections, relative to the analyzer's own answer. */
    public record Edits(List<String> confirmed, List<String> removed, List<String> added) {}

    /** The skills that count after the edits, with the scores and suggestions rebuilt from them. */
    public record Revision(
            List<ResumeDtos.EffectiveSkill> skills,
            List<RoleReadiness> roles,
            List<AnalysisResult.AnalysisSuggestion> suggestions,
            List<AnalysisResult.BestFitRole> bestFit) {}

    /**
     * Re-reads the stored resume text, applies the edits and returns the new skills, role
     * readiness and suggestions. The text is sent again from the database; the browser never
     * resends it.
     */
    public Revision revise(String text, List<String> targetRoles, Edits edits) {
        String body = post("/revise", new ReviseCall(text, targetRoles, edits.confirmed(), edits.removed(),
                edits.added()));
        return parse(body, Revision.class);
    }

    /** The request body of /analyze. Its toString hides the text: debug logging prints bodies. */
    private record AnalyzeCall(
            @JsonProperty("text") String text, @JsonProperty("target_roles") List<String> targetRoles) {
        @Override
        public String toString() {
            return "AnalyzeCall[text=<" + text.length() + " characters>, targetRoles=" + targetRoles + "]";
        }
    }

    private record SkillStrengthCall(
            @JsonProperty("skill_id") String skillId, @JsonProperty("strength") double strength) {}

    /** resume_text lets the analyzer add its meaning-level scores; it is not logged either. */
    private record JdMatchCall(
            @JsonProperty("jd_text") String jdText,
            @JsonProperty("skills") List<SkillStrengthCall> skills,
            @JsonProperty("resume_text") String resumeText) {
        @Override
        public String toString() {
            return "JdMatchCall[jdText=<" + jdText.length() + " characters>, skills=" + skills.size() + "]";
        }
    }

    private record ReviseCall(
            @JsonProperty("text") String text,
            @JsonProperty("target_roles") List<String> targetRoles,
            @JsonProperty("confirmed_skill_ids") List<String> confirmed,
            @JsonProperty("removed_skill_ids") List<String> removed,
            @JsonProperty("added_skill_ids") List<String> added) {
        @Override
        public String toString() {
            return "ReviseCall[text=<" + text.length() + " characters>, targetRoles=" + targetRoles + "]";
        }
    }

    private String post(String path, Object body) {
        try {
            String response = client.post().uri(path).contentType(MediaType.APPLICATION_JSON).body(body)
                    .retrieve().body(String.class);
            if (response == null || response.isBlank()) {
                throw new AiUnavailableException("The analyzer returned an empty answer", null);
            }
            return response;
        } catch (AiUnavailableException e) {
            throw e;
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 422) {
                // Not an outage: the request itself was refused. Only the status is logged.
                log.warn("Resume analyzer refused the request to {}", path);
                throw new AiRejectedException(e);
            }
            log.warn("Resume analyzer call to {} failed: {}", path, e.getClass().getSimpleName());
            throw new AiUnavailableException("The analyzer could not be reached or answered with an error", e);
        } catch (RuntimeException e) {
            // Only the exception type is logged: its message can include request details.
            log.warn("Resume analyzer call to {} failed: {}", path, e.getClass().getSimpleName());
            throw new AiUnavailableException("The analyzer could not be reached or answered with an error", e);
        }
    }

    private <T> T parse(String body, Class<T> type) {
        try {
            return snakeCase.readValue(body, type);
        } catch (RuntimeException e) {
            log.warn("Resume analyzer answer could not be read: {}", e.getClass().getSimpleName());
            throw new AiUnavailableException("The analyzer answered in an unexpected format", e);
        }
    }
}
