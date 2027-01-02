package com.placewise.api.roadmap;

import com.placewise.api.feature.RequiresFeature;
import com.placewise.api.roadmap.RoadmapDtos.NotesAnswer;
import com.placewise.api.roadmap.RoadmapDtos.Recommendation;
import com.placewise.api.roadmap.RoadmapDtos.RoadmapView;
import com.placewise.api.roadmap.RoadmapDtos.SetupRequest;
import com.placewise.api.roadmap.RoadmapDtos.TaskDone;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** A student's own roadmap. Students only (see {@code AccessRules}); every call is for the caller. */
@RestController
@RequestMapping("/api/v1/student/roadmap")
@RequiresFeature("learning.roadmap")
@Validated
class RoadmapController {

    private final RoadmapService roadmap;

    RoadmapController(RoadmapService roadmap) {
        this.roadmap = roadmap;
    }

    @GetMapping
    RoadmapView view(@AuthenticationPrincipal Jwt jwt) {
        return roadmap.view(me(jwt));
    }

    @PutMapping
    RoadmapView setup(@AuthenticationPrincipal Jwt jwt, @Valid @RequestBody SetupRequest request) {
        return roadmap.setup(me(jwt), request);
    }

    @PostMapping("/replan")
    RoadmapView replan(@AuthenticationPrincipal Jwt jwt) {
        return roadmap.replan(me(jwt));
    }

    @PatchMapping("/tasks/{id}")
    RoadmapView done(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @Valid @RequestBody TaskDone body) {
        return roadmap.setDone(me(jwt), id, body.done());
    }

    @GetMapping("/recommendations")
    @RequiresFeature("learning.recommendations")
    List<Recommendation> recommendations(@AuthenticationPrincipal Jwt jwt) {
        return roadmap.recommendations(me(jwt));
    }

    @PostMapping("/notes")
    @RequiresFeature("learning.ai_plan")
    NotesAnswer notes(@AuthenticationPrincipal Jwt jwt) {
        return roadmap.notes(me(jwt));
    }

    private static UUID me(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }
}
