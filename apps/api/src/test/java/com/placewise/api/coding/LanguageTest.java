package com.placewise.api.coding;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;

/** Each language gets the problem's base limit times its own factor. */
class LanguageTest {

    @Test
    void aTwoSecondBaseLimitBecomesTheLimitForEachLanguage() {
        assertThat(Language.CPP.limitMs(2000)).isEqualTo(2000);
        assertThat(Language.PYTHON.limitMs(2000)).isEqualTo(3000);
        assertThat(Language.JAVASCRIPT.limitMs(2000)).isEqualTo(3000);
        assertThat(Language.JAVA.limitMs(2000)).isEqualTo(4000);
    }

    @Test
    void aShorterBaseLimitIsScaledTheSameWay() {
        assertThat(Language.JAVA.limitMs(1000)).isEqualTo(2000);
        assertThat(Language.PYTHON.limitMs(500)).isEqualTo(750);
        assertThat(Language.CPP.limitMs(500)).isEqualTo(500);
    }

    @Test
    void theLongestLimitAProblemCanHaveFitsUnderTheRunnersCeiling() {
        // A base limit is at most 2000 ms (a database check), so no language can go past the ceiling.
        for (Language language : Language.values()) {
            assertThat(language.limitMs(2000)).isLessThanOrEqualTo(PistonClient.MAX_RUN_TIMEOUT_MS);
        }
    }

    @Test
    void theProblemPageListsTheLimitForEveryLanguage() {
        Map<String, Integer> limits = CodingService.limits(2000);
        assertThat(limits).containsOnly(Map.entry("python", 3000), Map.entry("java", 4000),
                Map.entry("cpp", 2000), Map.entry("javascript", 3000));
    }
}
