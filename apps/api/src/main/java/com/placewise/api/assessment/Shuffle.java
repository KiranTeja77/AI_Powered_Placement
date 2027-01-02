package com.placewise.api.assessment;

import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/**
 * A shuffle that comes out the same every time for the same seed and label, so a teacher reviewing an
 * attempt can see the order the student saw. {@link Random} is specified to give one sequence per seed on
 * every Java version, which is what makes this reproducible.
 */
final class Shuffle {

    private Shuffle() {}

    /** A copy of the items in an order fixed by the seed and the label (a section id, a question id). */
    static <T> List<T> of(List<T> items, long seed, String label) {
        List<T> copy = new ArrayList<>(items);
        Random random = new Random(seed * 31 + label.hashCode());
        for (int i = copy.size() - 1; i > 0; i--) {
            int j = random.nextInt(i + 1);
            T swap = copy.get(i);
            copy.set(i, copy.get(j));
            copy.set(j, swap);
        }
        return copy;
    }
}
