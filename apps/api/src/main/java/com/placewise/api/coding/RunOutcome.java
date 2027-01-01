package com.placewise.api.coding;

/**
 * What the runner reported for one program, reduced to what grading needs. The output is the
 * program's standard output; {@code compileFailed} is true when a compile step ran and failed.
 * Nothing in here is ever logged.
 */
public record RunOutcome(
        boolean compileFailed,
        boolean timedOut,
        boolean outputLimitHit,
        Integer exitCode,
        String stdout,
        String stderr,
        int wallTimeMs) {}
