package com.placewise.api.feature;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Request and response shapes for the feature manager. */
final class FeatureDtos {

    private FeatureDtos() {}

    /** What the signed-in user's role may use right now. */
    record MyFeatures(List<String> enabled) {}

    record AdminFeature(
            String key,
            String name,
            String description,
            String module,
            boolean enabled,
            List<String> allowedRoles,
            List<String> dependsOn,
            /** Flags that list this one in their dependsOn (direct only). */
            List<String> dependents,
            Instant updatedAt) {}

    record FlagChange(String key, String name, boolean from, boolean to) {}

    /** Every field is optional; only the ones sent change. */
    record UpdateFeatureRequest(Boolean enabled, List<String> allowedRoles, Boolean confirmCascade) {}

    record UpdateResult(List<FlagChange> changes, List<AdminFeature> features) {}

    record PresetSummary(UUID id, String name, String description, int enabledCount, int totalCount,
            Instant createdAt) {}

    record CreatePresetRequest(
            @NotBlank @Size(max = 60) String name,
            @Size(max = 300) String description) {}

    /** What applying a preset would do. {@code adjusted} lists flags kept off because a dependency is off. */
    record PresetPreview(PresetSummary preset, List<FlagChange> changes, List<String> adjusted) {}

    record ApplyResult(PresetSummary preset, List<FlagChange> changes, List<AdminFeature> features) {}

    record HistoryEntry(UUID id, Instant at, String actor, String action, String target, String targetName,
            Map<String, Object> details) {}
}
