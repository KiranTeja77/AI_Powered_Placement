package com.placewise.api.resume;

import java.time.Clock;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Once a day, removes uploaded resume files that no analysis was made from after a week. A student who
 * uploads a file and never analyzes it does not leave it stored for good. Only a count is logged.
 */
@Component
class UnusedFileCleaner {

    private static final Logger log = LoggerFactory.getLogger(UnusedFileCleaner.class);

    private final ResumeFileService files;
    private final Clock clock;
    private final Duration retention;

    UnusedFileCleaner(ResumeFileService files, Clock clock,
            @Value("${app.upload.unused-retention:7d}") Duration retention) {
        this.files = files;
        this.clock = clock;
        this.retention = retention;
    }

    @Scheduled(cron = "${app.upload.cleanup-cron:0 30 3 * * *}", zone = "UTC")
    void scheduled() {
        int removed = purge();
        if (removed > 0) {
            log.info("Removed {} uploaded resume files that were never used in an analysis", removed);
        }
    }

    /** Removes the unused files older than the retention period; returns how many. */
    int purge() {
        return files.purgeUnused(clock.instant().minus(retention));
    }
}
