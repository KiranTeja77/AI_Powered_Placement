package com.placewise.api.feature;

import com.placewise.api.audit.AuditRecorder;
import com.placewise.api.common.ApiException;
import com.placewise.api.feature.FeatureDtos.AdminFeature;
import com.placewise.api.feature.FeatureDtos.ApplyResult;
import com.placewise.api.feature.FeatureDtos.CreatePresetRequest;
import com.placewise.api.feature.FeatureDtos.FlagChange;
import com.placewise.api.feature.FeatureDtos.HistoryEntry;
import com.placewise.api.feature.FeatureDtos.PresetPreview;
import com.placewise.api.feature.FeatureDtos.PresetSummary;
import com.placewise.api.feature.FeatureDtos.UpdateFeatureRequest;
import com.placewise.api.feature.FeatureDtos.UpdateResult;
import com.placewise.api.feature.FeatureStore.PresetRow;
import com.placewise.api.user.Role;
import java.time.Clock;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

/**
 * The feature manager. A flag is available to a role only when it is on, the role is allowed, and
 * everything it depends on is on too. The change methods keep that last rule true for good: a flag
 * cannot be turned on while a dependency is off, and turning one off turns its dependents off.
 */
@Service
public class FeatureService {

    private static final TypeReference<Map<String, Boolean>> FLAG_MAP = new TypeReference<>() {};
    private static final TypeReference<Map<String, Object>> DETAILS = new TypeReference<>() {};

    private final FeatureStore store;
    private final AuditRecorder audit;
    private final ObjectMapper json;
    private final Clock clock;

    FeatureService(FeatureStore store, AuditRecorder audit, ObjectMapper json, Clock clock) {
        this.store = store;
        this.audit = audit;
        this.json = json;
        this.clock = clock;
    }

    // ---- reading: what a signed-in user may use

    /** Keys of the flags that are on, allowed for the role, and whose dependencies are all on. */
    @Transactional(readOnly = true)
    List<String> enabledFor(Role role) {
        List<FeatureFlag> flags = store.all();
        Set<String> live = effectivelyOn(flags);
        String name = role == null ? null : role.name();
        return flags.stream().filter(f -> live.contains(f.key()) && f.allowsRole(name)).map(FeatureFlag::key).toList();
    }

    /** True when the feature is on and every feature it depends on is on, whatever the role. For code that adapts to a feature. */
    @Transactional(readOnly = true)
    public boolean isOn(String key) {
        return effectivelyOn(store.all()).contains(key);
    }

    /** True when the endpoint's feature is on for this role. An unknown key is never available. */
    @Transactional(readOnly = true)
    boolean isAvailable(String key, Role role) {
        List<FeatureFlag> flags = store.all();
        FeatureFlag flag = flags.stream().filter(f -> f.key().equals(key)).findFirst().orElse(null);
        return flag != null && effectivelyOn(flags).contains(key) && flag.allowsRole(role == null ? null : role.name());
    }

    private static Set<String> effectivelyOn(List<FeatureFlag> flags) {
        Map<String, FeatureFlag> byKey = flags.stream().collect(Collectors.toMap(FeatureFlag::key, f -> f));
        Set<String> live = new LinkedHashSet<>();
        for (FeatureFlag f : flags) {
            if (f.enabled()) {
                live.add(f.key());
            }
        }
        boolean changed = true;
        while (changed) {
            changed = false;
            for (String key : List.copyOf(live)) {
                for (String dep : byKey.get(key).dependsOn()) {
                    if (!live.contains(dep)) {
                        live.remove(key);
                        changed = true;
                        break;
                    }
                }
            }
        }
        return live;
    }

    // ---- admin: flags

    @Transactional(readOnly = true)
    List<AdminFeature> adminList() {
        return toAdmin(store.all());
    }

    private static List<AdminFeature> toAdmin(List<FeatureFlag> flags) {
        Map<String, List<String>> dependents = new LinkedHashMap<>();
        for (FeatureFlag f : flags) {
            for (String dep : f.dependsOn()) {
                dependents.computeIfAbsent(dep, k -> new ArrayList<>()).add(f.key());
            }
        }
        return flags.stream().map(f -> new AdminFeature(f.key(), f.name(), f.description(), f.module(),
                f.enabled(), f.allowedRoles(), f.dependsOn(), dependents.getOrDefault(f.key(), List.of()),
                f.updatedAt())).toList();
    }

    @Transactional
    UpdateResult update(UUID actor, String key, UpdateFeatureRequest request) {
        store.lockAll();
        List<FeatureFlag> flags = store.all();
        Map<String, FeatureFlag> byKey = byKey(flags);
        FeatureFlag flag = byKey.get(key);
        if (flag == null) {
            throw ApiException.notFound("No feature named " + key + ".");
        }
        var now = clock.instant();
        List<FlagChange> changes = new ArrayList<>();

        if (request.enabled() != null && request.enabled() != flag.enabled()) {
            if (request.enabled()) {
                List<String> off = flag.dependsOn().stream().filter(d -> !byKey.get(d).enabled()).toList();
                if (!off.isEmpty()) {
                    throw new ApiException(HttpStatus.CONFLICT, "dependency_off",
                            "Turn on " + names(byKey, off) + " first.", Map.of("dependsOn", String.join(",", off)), null);
                }
                setEnabled(actor, flag, true, null, changes, now);
            } else {
                List<String> affected = enabledDependents(flags, key);
                if (!affected.isEmpty() && !Boolean.TRUE.equals(request.confirmCascade())) {
                    throw new ApiException(HttpStatus.CONFLICT, "cascade_required",
                            "Turning this off also turns off " + names(byKey, affected) + ".",
                            Map.of("affected", String.join(",", affected)), null);
                }
                setEnabled(actor, flag, false, null, changes, now);
                for (String child : affected) {
                    setEnabled(actor, byKey.get(child), false, "turned off because " + flag.name() + " was turned off",
                            changes, now);
                }
            }
        }

        if (request.allowedRoles() != null) {
            List<String> roles = normalizeRoles(request.allowedRoles());
            if (!roles.equals(flag.allowedRoles())) {
                store.setRoles(key, roles, actor, now);
                audit.record(actor, "feature.roles_changed", "feature", key,
                        Map.of("from", flag.allowedRoles(), "to", roles));
            }
        }
        return new UpdateResult(changes, toAdmin(store.all()));
    }

    private void setEnabled(UUID actor, FeatureFlag flag, boolean to, String reason, List<FlagChange> changes,
            java.time.Instant now) {
        store.setEnabled(flag.key(), to, actor, now);
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("from", flag.enabled());
        details.put("to", to);
        if (reason != null) {
            details.put("reason", reason);
        }
        audit.record(actor, "feature.toggled", "feature", flag.key(), details);
        changes.add(new FlagChange(flag.key(), flag.name(), flag.enabled(), to));
    }

    private static List<String> normalizeRoles(List<String> roles) {
        Set<String> clean = new LinkedHashSet<>();
        for (String role : roles) {
            try {
                clean.add(Role.valueOf(role).name());
            } catch (IllegalArgumentException | NullPointerException e) {
                throw ApiException.invalid("Some fields are not valid.", Map.of("allowedRoles", "Unknown role."));
            }
        }
        return List.copyOf(clean);
    }

    /** Flags that are on and rely, directly or through others, on the given one. */
    private static List<String> enabledDependents(List<FeatureFlag> flags, String key) {
        Set<String> found = new LinkedHashSet<>();
        boolean changed = true;
        while (changed) {
            changed = false;
            for (FeatureFlag f : flags) {
                if (!f.enabled() || found.contains(f.key())) {
                    continue;
                }
                if (f.dependsOn().contains(key) || f.dependsOn().stream().anyMatch(found::contains)) {
                    found.add(f.key());
                    changed = true;
                }
            }
        }
        return List.copyOf(found);
    }

    private static Map<String, FeatureFlag> byKey(List<FeatureFlag> flags) {
        return flags.stream().collect(Collectors.toMap(FeatureFlag::key, f -> f, (a, b) -> a, LinkedHashMap::new));
    }

    private static String names(Map<String, FeatureFlag> byKey, List<String> keys) {
        return keys.stream().map(k -> byKey.containsKey(k) ? byKey.get(k).name() : k)
                .collect(Collectors.joining(", "));
    }

    // ---- admin: presets

    @Transactional(readOnly = true)
    List<PresetSummary> presets() {
        int total = store.all().size();
        return store.presets().stream().map(p -> summary(p, total)).toList();
    }

    private PresetSummary summary(PresetRow row, int total) {
        long on = flagsOf(row).values().stream().filter(Boolean::booleanValue).count();
        return new PresetSummary(row.id(), row.name(), row.description(), (int) on, total, row.createdAt());
    }

    private Map<String, Boolean> flagsOf(PresetRow row) {
        return json.readValue(row.flagsJson(), FLAG_MAP);
    }

    /** Saves the current on/off state of every flag under a name. */
    @Transactional
    PresetSummary createPreset(UUID actor, CreatePresetRequest request) {
        String name = request.name().trim();
        if (name.isEmpty()) {
            throw ApiException.invalid("Some fields are not valid.", Map.of("name", "Enter a name."));
        }
        if (store.presetNameTaken(name)) {
            throw ApiException.conflict("A preset with this name already exists.",
                    Map.of("name", "A preset with this name already exists."));
        }
        List<FeatureFlag> flags = store.all();
        Map<String, Boolean> state = new LinkedHashMap<>();
        flags.forEach(f -> state.put(f.key(), f.enabled()));
        String description = request.description() == null ? "" : request.description().trim();
        UUID id = store.insertPreset(name, description, json.writeValueAsString(state), actor);
        audit.record(actor, "feature.preset_created", "feature_preset", name,
                Map.of("enabled", state.values().stream().filter(Boolean::booleanValue).count(),
                        "total", state.size()));
        return summary(store.preset(id).orElseThrow(), flags.size());
    }

    @Transactional
    void deletePreset(UUID actor, UUID id) {
        PresetRow row = store.preset(id).orElseThrow(() -> ApiException.notFound("No such preset."));
        store.deletePreset(id);
        audit.record(actor, "feature.preset_deleted", "feature_preset", row.name(), Map.of());
    }

    @Transactional(readOnly = true)
    PresetPreview preview(UUID id) {
        PresetRow row = store.preset(id).orElseThrow(() -> ApiException.notFound("No such preset."));
        List<FeatureFlag> flags = store.all();
        Plan plan = plan(flags, flagsOf(row));
        return new PresetPreview(summary(row, flags.size()), plan.changes(), plan.adjusted());
    }

    @Transactional
    ApplyResult apply(UUID actor, UUID id) {
        store.lockAll();
        PresetRow row = store.preset(id).orElseThrow(() -> ApiException.notFound("No such preset."));
        List<FeatureFlag> flags = store.all();
        Map<String, FeatureFlag> byKey = byKey(flags);
        Plan plan = plan(flags, flagsOf(row));
        var now = clock.instant();
        List<FlagChange> applied = new ArrayList<>();
        for (FlagChange change : plan.changes()) {
            setEnabled(actor, byKey.get(change.key()), change.to(), "preset " + row.name(), applied, now);
        }
        audit.record(actor, "feature.preset_applied", "feature_preset", row.name(),
                Map.of("changed", applied.size(), "adjusted", plan.adjusted()));
        return new ApplyResult(summary(row, flags.size()), applied, toAdmin(store.all()));
    }

    private record Plan(List<FlagChange> changes, List<String> adjusted) {}

    /**
     * The flags a preset would change. Flags the preset does not mention keep their state. A flag
     * the preset leaves on while a dependency ends up off is kept off, and listed as adjusted.
     */
    private static Plan plan(List<FeatureFlag> flags, Map<String, Boolean> preset) {
        Map<String, Boolean> target = new LinkedHashMap<>();
        flags.forEach(f -> target.put(f.key(), preset.getOrDefault(f.key(), f.enabled())));
        Set<String> adjusted = new LinkedHashSet<>();
        boolean changed = true;
        while (changed) {
            changed = false;
            for (FeatureFlag f : flags) {
                if (target.get(f.key()) && f.dependsOn().stream().anyMatch(d -> !target.get(d))) {
                    target.put(f.key(), false);
                    adjusted.add(f.key());
                    changed = true;
                }
            }
        }
        List<FlagChange> changes = flags.stream().filter(f -> f.enabled() != target.get(f.key()))
                .map(f -> new FlagChange(f.key(), f.name(), f.enabled(), target.get(f.key()))).toList();
        return new Plan(changes, List.copyOf(adjusted));
    }

    // ---- admin: history

    @Transactional(readOnly = true)
    List<HistoryEntry> history(int limit) {
        Map<String, FeatureFlag> byKey = byKey(store.all());
        return store.history(limit).stream().map(row -> {
            String targetName = row.targetType().equals("feature") && byKey.containsKey(row.targetKey())
                    ? byKey.get(row.targetKey()).name() : row.targetKey();
            return new HistoryEntry(row.id(), row.at(), row.actor(), row.action(), row.targetKey(), targetName,
                    json.readValue(row.detailsJson(), DETAILS));
        }).toList();
    }
}
