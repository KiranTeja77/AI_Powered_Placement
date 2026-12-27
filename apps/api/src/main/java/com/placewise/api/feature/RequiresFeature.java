package com.placewise.api.feature;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks an endpoint, or every endpoint of a controller, as part of a feature that an admin can
 * switch off. While the feature is off, or switched off for the caller's role, the request gets a
 * 404 as if the endpoint did not exist. A method's annotation wins over its class's.
 */
@Documented
@Retention(RetentionPolicy.RUNTIME)
@Target({ElementType.TYPE, ElementType.METHOD})
public @interface RequiresFeature {

    /** The {@code feature_flag.key} that must be on. */
    String value();
}
