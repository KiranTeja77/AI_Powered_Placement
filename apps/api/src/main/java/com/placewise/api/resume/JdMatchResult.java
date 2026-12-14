package com.placewise.api.resume;

import java.util.List;

/** The analyzer's answer for /jd-match, read from snake_case and served as camelCase. */
public record JdMatchResult(
        String engineVersion,
        String taxonomyVersion,
        double matchPercent,
        double earned,
        double maximum,
        List<Requirement> requirements,
        List<Extra> extra,
        /** Meaning-level similarity (0 to 1) of the whole resume and the whole job description. */
        Double semanticSimilarity) {

    /** A skill the job description asks for, with the sentence it came from. */
    public record Requirement(
            String skillId,
            String name,
            String category,
            String level,
            String status,
            double strength,
            int start,
            int end,
            String matchedText,
            String sentence,
            int sentenceStart,
            /** The resume sentence most similar to {@code sentence}. Absent when that layer is off. */
            SemanticSentence semanticBest) {}

    public record SemanticSentence(String sentence, int start, int end, double similarity) {}

    public record Extra(String skillId, String name) {}
}
