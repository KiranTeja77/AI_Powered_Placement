package com.placewise.api.feature;

import com.placewise.api.feature.FeatureDtos.MyFeatures;
import com.placewise.api.user.Role;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Which features the signed-in user's role may use. The web app hides everything else. */
@RestController
@RequestMapping("/api/v1/features")
class FeatureController {

    private final FeatureService features;

    FeatureController(FeatureService features) {
        this.features = features;
    }

    @GetMapping
    MyFeatures mine(@AuthenticationPrincipal Jwt jwt) {
        return new MyFeatures(features.enabledFor(Role.valueOf(jwt.getClaimAsString("role"))));
    }
}
