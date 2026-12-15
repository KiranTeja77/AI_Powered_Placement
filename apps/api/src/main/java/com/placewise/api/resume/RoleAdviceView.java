package com.placewise.api.resume;

import java.time.Instant;

/** What the advice card shows: whether advice is available, the saved advice if any, and the calls left today. */
public record RoleAdviceView(
        boolean enabled, RoleAdviceResult advice, Instant generatedAt, int remainingToday, int dailyLimit) {}
