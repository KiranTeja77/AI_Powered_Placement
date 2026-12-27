package com.placewise.api.feature;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Puts the feature check in front of every API handler. */
@Configuration
class FeatureWebConfig implements WebMvcConfigurer {

    private final FeatureService features;

    FeatureWebConfig(FeatureService features) {
        this.features = features;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new FeatureInterceptor(features)).addPathPatterns("/api/**");
    }
}
