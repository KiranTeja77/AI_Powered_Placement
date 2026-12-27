package com.placewise.api.resume;

import java.util.List;

/**
 * What the analyzer returns for one resume, as the API serves and stores it.
 *
 * <p>Positions (start, end, snippetStart) are character offsets into the text the student
 * submitted. Skills are never reported without evidence: every one has at least one entry in
 * {@code evidence} pointing at the words it came from.
 */
public record AnalysisResult(
        String engineVersion,
        String taxonomyVersion,
        int textLength,
        List<AnalysisSection> sections,
        AnalysisFields fields,
        List<AnalysisSkill> skills,
        List<RoleReadiness> roles,
        List<AnalysisSuggestion> suggestions,
        /** Absent on analyses made before the quality checks existed. */
        AnalysisQuality quality,
        /** The trained classifier's guess at the resume's field. Absent when that layer is off. */
        PredictedCategory predictedCategory,
        /** The roles of the whole catalogue the resume fits best. Absent on analyses made before this existed. */
        List<BestFitRole> bestFit) {

    /** Skills carry snippets of the resume, so only counts are printed. */
    @Override
    public String toString() {
        return "AnalysisResult[engineVersion=" + engineVersion + ", skills=" + (skills == null ? 0 : skills.size()) + "]";
    }

    public record AnalysisSection(String name, String heading, int start, int end) {}

    public record AnalysisSpan(int start, int end, String text) {}

    public record AnalysisLink(String kind, int start, int end, String text) {}

    public record AnalysisEducation(String degree, int start, int end, String line) {}

    public record AnalysisCgpa(String kind, double value, double scale, int start, int end, String text) {}

    public record AnalysisFields(
            List<AnalysisSpan> emails,
            List<AnalysisSpan> phones,
            List<AnalysisLink> links,
            List<AnalysisEducation> education,
            AnalysisCgpa cgpa,
            List<AnalysisSpan> projectTitles) {}

    /** One place a skill was found: resume[start:end] equals matchedText. */
    public record AnalysisEvidence(
            int start, int end, String matchedText, String section, String snippet, int snippetStart) {}

    /**
     * A skill found in the resume. status is "detected" or "possible" (a close spelling the student
     * should confirm; never scored). grade is "applied" (used in a project or job) or "listed".
     */
    public record AnalysisSkill(
            String id,
            String name,
            String category,
            String status,
            String grade,
            double strength,
            boolean countsTowardScore,
            int mentionCount,
            List<AnalysisEvidence> evidence,
            Double similarity) {}

    public record AnalysisBreakdown(
            String importance,
            int weight,
            int matched,
            int partial,
            int possible,
            int missing,
            double earned,
            double maximum) {}

    /** One skill a role needs and how the resume measures up. status: matched, partial, possible, missing. */
    public record AnalysisGapItem(
            String skillId,
            String name,
            String importance,
            int weight,
            String status,
            double strength,
            double points) {}

    /** Readiness for one role: score = earned / maximum x 100, always with its breakdown. */
    public record RoleReadiness(
            String roleId,
            String name,
            double score,
            double earned,
            double maximum,
            List<AnalysisBreakdown> byImportance,
            List<AnalysisGapItem> items,
            /** Meaning-level fit (0 to 1) between the resume and the role. Absent when that layer is off. */
            Double semanticFit) {}

    /** One of the classifier's top categories. */
    public record CategoryScore(String label, double probability) {}

    /** A word of the resume and how strongly it pushed toward the predicted category. */
    public record CategoryWord(String word, double weight) {}

    /**
     * The trained classifier's guess, with the words behind it. Its labels are US job titles that do
     * not map one-to-one to our roles; it is a rough signal and never changes a score.
     */
    public record PredictedCategory(
            List<CategoryScore> categories, List<CategoryWord> topWords, String note, String model) {}

    /** A skill named in a best-fit entry: a matched core skill, or the main one still missing. */
    public record BestFitSkill(String skillId, String name, String status) {}

    /**
     * One of the roles the resume fits best, whichever roles the student chose. score is the same
     * readiness figure the rule engine gives every role; categoryMatch is the classifier category
     * that points to this role, shown as supporting evidence only.
     */
    public record BestFitRole(
            String roleId,
            String name,
            String group,
            double score,
            List<BestFitSkill> matchedCore,
            int coreTotal,
            BestFitSkill mainMissing,
            String categoryMatch) {}

    public record AnalysisSuggestion(
            String id, String kind, String priority, String message, String reason, List<String> skills) {}

    /** group: structure, impact, evidence or contact. severity: high, medium or low (when not passed). */
    public record QualityCheck(
            String id, String group, boolean passed, String severity, String message, Integer start, Integer end) {}

    public record QualityScore(String group, String label, double score, double weight) {}

    /** How well the resume is written: an overall 0-100 score, four weighted group scores and the checks. */
    public record AnalysisQuality(double score, List<QualityScore> scores, List<QualityCheck> checks) {}
}
