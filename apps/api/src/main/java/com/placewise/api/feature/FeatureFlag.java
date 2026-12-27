package com.placewise.api.feature;

import java.time.Instant;
import java.util.List;

/** One row of {@code feature_flag}. */
record FeatureFlag(
        String key,
        String name,
        String description,
        String module,
        boolean enabled,
        List<String> allowedRoles,
        List<String> dependsOn,
        int sortOrder,
        Instant updatedAt) {

    boolean allowsRole(String role) {
        return allowedRoles.isEmpty() || (role != null && allowedRoles.contains(role));
    }
}
