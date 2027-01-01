package com.placewise.api.coding;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.placewise.api.common.ApiException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class RunRateLimiterTest {

    /** A clock a test can move. */
    private static final class MovingClock extends Clock {
        private Instant now = Instant.parse("2027-01-01T10:00:00Z");

        void advance(Duration by) {
            now = now.plus(by);
        }

        @Override
        public java.time.ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    @Test
    void tenRunsAreAllowedInAMinuteAndTheEleventhIsRefusedWithAWait() {
        MovingClock clock = new MovingClock();
        RunRateLimiter limiter = new RunRateLimiter(clock, 10);
        UUID student = UUID.randomUUID();
        for (int i = 0; i < 10; i++) {
            limiter.acquire(student);
            clock.advance(Duration.ofSeconds(2));
        }
        assertThatThrownBy(() -> limiter.acquire(student)).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.status().value()).isEqualTo(429);
            assertThat(e.retryAfterSeconds()).isBetween(1L, 60L);
        });
    }

    @Test
    void theWindowSlidesSoOldRunsStopCounting() {
        MovingClock clock = new MovingClock();
        RunRateLimiter limiter = new RunRateLimiter(clock, 2);
        UUID student = UUID.randomUUID();
        limiter.acquire(student);
        limiter.acquire(student);
        clock.advance(Duration.ofSeconds(61));
        assertThatCode(() -> limiter.acquire(student)).doesNotThrowAnyException();
    }

    @Test
    void oneStudentsRunsDoNotCountAgainstAnother() {
        RunRateLimiter limiter = new RunRateLimiter(new MovingClock(), 1);
        limiter.acquire(UUID.randomUUID());
        assertThatCode(() -> limiter.acquire(UUID.randomUUID())).doesNotThrowAnyException();
    }
}
