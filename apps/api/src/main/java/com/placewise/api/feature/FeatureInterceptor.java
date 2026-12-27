package com.placewise.api.feature;

import com.placewise.api.common.ApiException;
import com.placewise.api.user.Role;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * Runs after the security filters, so an anonymous caller still gets 401 and a caller of the wrong
 * role still gets 403. Only a request that was otherwise allowed is turned into a 404 here.
 */
class FeatureInterceptor implements HandlerInterceptor {

    private final FeatureService features;

    FeatureInterceptor(FeatureService features) {
        this.features = features;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!(handler instanceof HandlerMethod method)) {
            return true;
        }
        RequiresFeature required = method.getMethodAnnotation(RequiresFeature.class);
        if (required == null) {
            required = AnnotatedElementUtils.findMergedAnnotation(method.getBeanType(), RequiresFeature.class);
        }
        if (required != null && !features.isAvailable(required.value(), currentRole())) {
            throw ApiException.notFound("Not found.");
        }
        return true;
    }

    private static Role currentRole() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) {
            return null;
        }
        for (GrantedAuthority authority : auth.getAuthorities()) {
            String name = authority.getAuthority();
            if (name != null && name.startsWith("ROLE_")) {
                try {
                    return Role.valueOf(name.substring("ROLE_".length()));
                } catch (IllegalArgumentException ignored) {
                    // not one of ours
                }
            }
        }
        return null;
    }
}
