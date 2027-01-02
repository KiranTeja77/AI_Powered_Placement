package com.placewise.api.roadmap;

import com.placewise.api.roadmap.RoadmapDtos.RoadmapView;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Read-only hook for mentoring: a teacher sees the stored roadmap of a student assigned to them.
 * The screen for it arrives with the mentoring phase; nothing here changes a plan. The flag is checked
 * in the service, because the roadmap flag is a student one and a teacher is not in its roles.
 */
@RestController
@RequestMapping("/api/v1/faculty/roadmaps")
class FacultyRoadmapController {

    private final RoadmapService roadmap;

    FacultyRoadmapController(RoadmapService roadmap) {
        this.roadmap = roadmap;
    }

    @GetMapping("/{studentId}")
    RoadmapView view(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID studentId) {
        return roadmap.forFaculty(UUID.fromString(jwt.getSubject()), studentId);
    }
}
