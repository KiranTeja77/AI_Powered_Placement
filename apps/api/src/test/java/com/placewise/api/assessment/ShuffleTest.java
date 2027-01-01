package com.placewise.api.assessment;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class ShuffleTest {

    private static final List<Integer> ITEMS = List.of(1, 2, 3, 4, 5, 6, 7, 8, 9, 10);

    @Test
    void theSameSeedAndLabelGiveTheSameOrder() {
        assertThat(Shuffle.of(ITEMS, 42L, "s1")).isEqualTo(Shuffle.of(ITEMS, 42L, "s1"));
    }

    @Test
    void aDifferentSeedOrLabelGivesADifferentOrder() {
        assertThat(Shuffle.of(ITEMS, 42L, "s1")).isNotEqualTo(Shuffle.of(ITEMS, 43L, "s1"));
        assertThat(Shuffle.of(ITEMS, 42L, "s1")).isNotEqualTo(Shuffle.of(ITEMS, 42L, "s2"));
    }

    @Test
    void itKeepsEveryItemAndLeavesTheInputAlone() {
        List<Integer> shuffled = Shuffle.of(ITEMS, 7L, "x");
        assertThat(shuffled).containsExactlyInAnyOrderElementsOf(ITEMS);
        assertThat(ITEMS).containsExactly(1, 2, 3, 4, 5, 6, 7, 8, 9, 10);
    }

    @Test
    void anEmptyOrSingleListComesBackAsIs() {
        assertThat(Shuffle.of(List.<Integer>of(), 1L, "x")).isEmpty();
        assertThat(Shuffle.of(List.of(5), 1L, "x")).containsExactly(5);
    }
}
