package com.placewise.api.resume;

import com.placewise.api.common.ApiException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * The student's daily allowance of language-model requests. Career advice and roadmap notes draw on
 * the same allowance (`app.llm.daily-limit`, counted over the last 24 hours), so one student cannot
 * use more of the shared free tier than the limit says.
 */
@Component
public class LlmQuota {

    private static final Duration WINDOW = Duration.ofHours(24);

    private final LlmCallRepository calls;
    private final Clock clock;
    private final int dailyLimit;

    LlmQuota(LlmCallRepository calls, Clock clock, @Value("${app.llm.daily-limit:20}") int dailyLimit) {
        this.calls = calls;
        this.clock = clock;
        this.dailyLimit = dailyLimit;
    }

    public int left(UUID studentId) {
        return Math.max(0, dailyLimit - recent(studentId).size());
    }

    /** Throws 429 with the time the limit lifts when the allowance is used up. */
    public void check(UUID studentId) {
        List<LlmCall> recent = recent(studentId);
        if (recent.size() >= dailyLimit) {
            Instant lifts = recent.get(recent.size() - dailyLimit).getCreatedAt().plus(WINDOW);
            throw ApiException.tooManyRequests(
                    "You have used today's " + dailyLimit + " AI requests. Try again later.",
                    Math.max(1, Duration.between(clock.instant(), lifts).toSeconds()));
        }
    }

    /** Counts one request. Call it only after the model answered. */
    public void record(UUID studentId) {
        calls.save(new LlmCall(studentId, clock.instant()));
    }

    private List<LlmCall> recent(UUID studentId) {
        return calls.findByStudentIdAndCreatedAtGreaterThanEqualOrderByCreatedAtAsc(
                studentId, clock.instant().minus(WINDOW));
    }
}
