package com.placewise.api.common;

import com.placewise.api.coding.RunnerReadiness;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
class HealthController {

    private final RunnerReadiness runner;

    HealthController(RunnerReadiness runner) {
        this.runner = runner;
    }

    /** The API is up whenever this answers; "runner" says whether code can be run yet (warming_up, ready, unavailable). */
    @GetMapping("/health")
    Map<String, String> health() {
        return Map.of("status", "ok", "runner", runner.status().label());
    }
}
