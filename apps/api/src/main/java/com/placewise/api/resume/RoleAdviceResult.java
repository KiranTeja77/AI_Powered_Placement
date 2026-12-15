package com.placewise.api.resume;

import java.util.List;

/**
 * The analyzer's checked career recommendations. Every cited skill id and quotation was verified
 * against the analysis before it got here. Nothing in it is a score: scores come from the rule engine.
 */
public record RoleAdviceResult(
        /** ok, disabled, unavailable or rate_limited (the provider's own limit). */
        String status,
        List<Recommendation> recommendations,
        int dropped,
        /** Recommendations whose fit level was lowered to agree with the rule engine's readiness. */
        Integer downgraded,
        String provider,
        String model) {

    public record Recommendation(
            String title,
            /** A catalogue role id, or "outside_catalogue". */
            String catalogueRoleId,
            /** strong, possible or stretch. */
            String fit,
            /** The level the model asked for, when the code lowered it. Otherwise null. */
            String downgradedFrom,
            List<Reason> reasons,
            List<SkillToBuild> skillsToBuild) {}

    public record Reason(String text, List<String> skillIds, String quote) {}

    public record SkillToBuild(String name, String skillId) {}
}

