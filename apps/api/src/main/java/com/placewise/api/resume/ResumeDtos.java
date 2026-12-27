package com.placewise.api.resume;

import com.placewise.api.resume.AnalysisResult.AnalysisSuggestion;
import com.placewise.api.resume.AnalysisResult.BestFitRole;
import com.placewise.api.resume.AnalysisResult.RoleReadiness;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Requests and responses of the resume endpoints. */
public final class ResumeDtos {

    private ResumeDtos() {}

    /**
     * The resume text (200 to 20,000 characters) and the role slugs to measure it against. With no
     * target roles every role is scored.
     */
    public record AnalyzeRequest(
            @NotNull(message = "Paste your resume text")
            @Size(max = 20_000, message = "Use 20,000 characters or fewer") String text,
            @Size(max = 30, message = "Choose up to 30 roles") List<String> targetRoles,
            /** An uploaded file this text came from (after the student reviewed it), or null for pasted text. */
            UUID fileId) {

        /** Never prints the resume: framework debug logging calls toString on request bodies. */
        @Override
        public String toString() {
            return "AnalyzeRequest[text=<" + (text == null ? 0 : text.length()) + " characters>, targetRoles="
                    + targetRoles + "]";
        }
    }

    /**
     * The student's edits, always relative to the analyzer's original answer (so sending the same
     * body twice gives the same result, and empty lists reset the analysis).
     */
    public record UpdateSkillsRequest(
            @NotNull @Size(max = 200) List<String> confirmedSkillIds,
            @NotNull @Size(max = 500) List<String> removedSkillIds,
            @NotNull @Size(max = 200) List<String> addedSkillIds) {}

    public record TargetRole(String slug, String name) {}

    /** A skill that counts toward the readiness scores, and where it came from. */
    public record EffectiveSkill(
            String id, String name, String category, double strength, String grade, String source) {}

    /**
     * The skills, role readiness and suggestions after the student's edits (or the analyzer's own,
     * if there are none).
     */
    public record EffectiveAnalysis(
            List<EffectiveSkill> skills,
            List<RoleReadiness> roles,
            List<AnalysisSuggestion> suggestions,
            List<BestFitRole> bestFit) {}

    public record SkillEdits(
            List<String> confirmedSkillIds,
            List<String> removedSkillIds,
            List<String> addedSkillIds,
            Instant updatedAt) {}

    public record AnalysisDetail(
            UUID id,
            Instant createdAt,
            Instant updatedAt,
            List<TargetRole> targetRoles,
            AnalysisResult result,
            SkillEdits edits,
            EffectiveAnalysis effective,
            /** The resume text as submitted, for the owner only. Never logged. */
            String text,
            /** True when the analyzer is now a newer version than the one that made this analysis. */
            boolean outdated,
            /** The uploaded file the text came from, or null when it was pasted or the file was deleted. */
            SourceFile sourceFile) {

        /** Evidence snippets and contact details come from the resume, so they are not printed. */
        @Override
        public String toString() {
            return "AnalysisDetail[id=" + id + "]";
        }
    }

    /** One row of the history list. topScore is the best readiness among the roles of the analysis. */
    public record AnalysisSummary(
            UUID id,
            Instant createdAt,
            List<TargetRole> targetRoles,
            TargetRole topRole,
            Double topScore,
            int skillCount,
            boolean edited,
            String engineVersion) {}

    /** What is stored in resume_analysis.confirmed_skills. */
    record StoredEdits(
            List<String> confirmedSkillIds,
            List<String> removedSkillIds,
            List<String> addedSkillIds,
            List<EffectiveSkill> skills,
            List<RoleReadiness> roles,
            List<AnalysisSuggestion> suggestions,
            /** Absent on edits saved before best-fit existed. */
            List<BestFitRole> bestFit,
            String updatedAt) {}

    // ------------------------------------------------------------------ job description match

    /** A pasted job description, 200 to 8,000 characters. */
    public record JdMatchRequest(
            @NotNull(message = "Paste the job description")
            @Size(max = 8_000, message = "Use 8,000 characters or fewer") String text) {

        /** Never prints the text: framework debug logging calls toString on request bodies. */
        @Override
        public String toString() {
            return "JdMatchRequest[text=<" + (text == null ? 0 : text.length()) + " characters>]";
        }
    }

    /** One row of the match history for an analysis. */
    public record JdMatchSummary(
            UUID id, Instant createdAt, double matchPercent, int matched, int partial, int missing,
            int total, String preview) {}

    /** A saved match, with the job description it was made from. */
    public record JdMatchDetail(UUID id, UUID analysisId, Instant createdAt, String text, JdMatchResult result) {}

    /** An uploaded resume file, as shown to its owner. */
    public record SourceFile(
            UUID id,
            String name,
            String contentType,
            long sizeBytes,
            String method,
            int pageCount,
            Double ocrConfidence,
            Instant createdAt) {}

    /** The stored file and the text read from it, to be reviewed before the analysis. */
    public record UploadedFile(SourceFile file, ExtractionResult extraction) {}
}
