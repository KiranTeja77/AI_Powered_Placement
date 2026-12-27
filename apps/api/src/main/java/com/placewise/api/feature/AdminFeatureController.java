package com.placewise.api.feature;

import com.placewise.api.feature.FeatureDtos.AdminFeature;
import com.placewise.api.feature.FeatureDtos.ApplyResult;
import com.placewise.api.feature.FeatureDtos.CreatePresetRequest;
import com.placewise.api.feature.FeatureDtos.HistoryEntry;
import com.placewise.api.feature.FeatureDtos.PresetPreview;
import com.placewise.api.feature.FeatureDtos.PresetSummary;
import com.placewise.api.feature.FeatureDtos.UpdateFeatureRequest;
import com.placewise.api.feature.FeatureDtos.UpdateResult;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Switch features on and off, and save or apply presets. The security rules restrict the path to admins. */
@RestController
@RequestMapping("/api/v1/admin/features")
class AdminFeatureController {

    private final FeatureService features;

    AdminFeatureController(FeatureService features) {
        this.features = features;
    }

    private static UUID actor(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }

    @GetMapping
    List<AdminFeature> list() {
        return features.adminList();
    }

    /** Turn a feature on or off, or change which roles see it. Turning off a parent needs confirmCascade. */
    @PatchMapping("/{key}")
    UpdateResult update(@AuthenticationPrincipal Jwt jwt, @PathVariable String key,
            @RequestBody UpdateFeatureRequest request) {
        return features.update(actor(jwt), key, request);
    }

    @GetMapping("/history")
    List<HistoryEntry> history(@RequestParam(defaultValue = "50") @Min(1) @Max(200) int limit) {
        return features.history(limit);
    }

    @GetMapping("/presets")
    List<PresetSummary> presets() {
        return features.presets();
    }

    @PostMapping("/presets")
    @ResponseStatus(HttpStatus.CREATED)
    PresetSummary createPreset(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CreatePresetRequest request) {
        return features.createPreset(actor(jwt), request);
    }

    @DeleteMapping("/presets/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deletePreset(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        features.deletePreset(actor(jwt), id);
    }

    /** What applying the preset would change, without changing anything. */
    @GetMapping("/presets/{id}/preview")
    PresetPreview preview(@PathVariable UUID id) {
        return features.preview(id);
    }

    @PostMapping("/presets/{id}/apply")
    ApplyResult apply(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return features.apply(actor(jwt), id);
    }
}
