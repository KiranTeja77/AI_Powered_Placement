package com.placewise.api.coding;

import com.placewise.api.common.ApiException;
import com.placewise.api.common.AppProperties;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * At most {@code app.coding.per-minute} runs and submissions per student in any 60 seconds. A sliding
 * window kept in memory, which is right for one API instance; a second instance would need the count
 * shared between them.
 */
@Component
public class RunRateLimiter {

    private static final Duration WINDOW = Duration.ofMinutes(1);

    private final Map<UUID, Deque<Instant>> calls = new ConcurrentHashMap<>();
    private final Clock clock;
    private final int limit;

    @Autowired
    RunRateLimiter(Clock clock, AppProperties props) {
        this(clock, props.coding().perMinute());
    }

    RunRateLimiter(Clock clock, int limit) {
        this.clock = clock;
        this.limit = limit;
    }

    /** Counts one run for the student, or throws 429 saying how long to wait. */
    public void acquire(UUID student) {
        Instant now = clock.instant();
        Deque<Instant> window = calls.computeIfAbsent(student, k -> new ArrayDeque<>());
        synchronized (window) {
            while (!window.isEmpty() && !window.peekFirst().isAfter(now.minus(WINDOW))) {
                window.pollFirst();
            }
            if (window.size() >= limit) {
                long wait = Math.max(1, Duration.between(now, window.peekFirst().plus(WINDOW)).toSeconds() + 1);
                throw ApiException.tooManyRequests(
                        "You can run code " + limit + " times a minute. Try again shortly.", wait);
            }
            window.addLast(now);
        }
    }
}
