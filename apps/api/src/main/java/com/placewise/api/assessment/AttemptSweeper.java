package com.placewise.api.assessment;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Every 15 seconds, submits the attempts whose time ran out, so a student who closed the tab still gets a
 * score and the teacher sees the attempt. Only a count is logged.
 */
@Component
class AttemptSweeper {

    private static final Logger log = LoggerFactory.getLogger(AttemptSweeper.class);

    private final AttemptService attempts;

    AttemptSweeper(AttemptService attempts) {
        this.attempts = attempts;
    }

    @Scheduled(fixedDelayString = "${app.assessments.sweep-delay:PT15S}", initialDelayString = "PT30S")
    void sweep() {
        int closed = attempts.sweepExpired();
        if (closed > 0) {
            log.info("Submitted {} attempts whose time ran out", closed);
        }
    }
}
