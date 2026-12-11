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
        List<Extra> extra) {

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
            int sentenceStart) {}

    public record Extra(String skillId, String name) {}
}
