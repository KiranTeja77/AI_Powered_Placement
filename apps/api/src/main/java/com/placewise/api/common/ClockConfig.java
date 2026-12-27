package com.placewise.api.common;

import java.time.Clock;
import java.time.Duration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class ClockConfig {

    /**
     * The system clock, cut to whole microseconds. PostgreSQL keeps microseconds, so a time written with
     * nanoseconds would read back as a different value, and the same record would look changed.
     */
    @Bean
    Clock clock() {
        return Clock.tick(Clock.systemUTC(), Duration.ofNanos(1_000));
    }
}
