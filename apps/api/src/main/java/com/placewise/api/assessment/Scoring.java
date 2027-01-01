package com.placewise.api.assessment;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Marks one answer. Pure functions, so the rules can be tested without a database.
 *
 * <p>Choice and numeric questions are marked by the server the moment an attempt is scored: full marks
 * or none, no negative marking. Short answers and coding answers are not guessed at: they stay
 * pending (null) until a teacher marks them.
 */
final class Scoring {

    private Scoring() {}

    record Option(String text, boolean correct) {}

    /** What is needed to mark a question. Never sent to a student. */
    record Key(String type, BigDecimal marks, List<Option> options, BigDecimal numericAnswer,
            BigDecimal tolerance) {}

    /** {@code correct} and {@code awarded} are both null while the answer waits for a teacher. */
    record Grade(Boolean correct, BigDecimal awarded) {

        boolean pending() {
            return awarded == null;
        }
    }

    static Grade grade(Key key, List<String> response) {
        List<String> given = response == null ? List.of() : response.stream().map(String::trim)
                .filter(s -> !s.isEmpty()).toList();
        boolean manual = key.type().equals("short_answer") || key.type().equals("coding");
        if (given.isEmpty()) {
            // Nothing written: that is zero, not "waiting for a teacher".
            return new Grade(false, BigDecimal.ZERO);
        }
        if (manual) {
            return new Grade(null, null);
        }
        boolean right = switch (key.type()) {
            case "mcq_single" -> given.size() == 1 && correctTexts(key).contains(given.get(0));
            case "mcq_multi" -> new HashSet<>(given).equals(correctTexts(key)) && given.size() == correctTexts(key).size();
            case "numeric" -> isWithinTolerance(key, given.get(0));
            default -> false;
        };
        return new Grade(right, right ? key.marks() : BigDecimal.ZERO);
    }

    private static Set<String> correctTexts(Key key) {
        Set<String> texts = new HashSet<>();
        for (Option option : key.options()) {
            if (option.correct()) {
                texts.add(option.text().trim());
            }
        }
        return texts;
    }

    private static boolean isWithinTolerance(Key key, String text) {
        try {
            BigDecimal value = new BigDecimal(text.trim());
            BigDecimal tolerance = key.tolerance() == null ? BigDecimal.ZERO : key.tolerance();
            return value.subtract(key.numericAnswer()).abs().compareTo(tolerance) <= 0;
        } catch (NumberFormatException notANumber) {
            return false;
        }
    }

    /** The answer a student is shown when they review: the correct options or number, in words. */
    static String describeCorrect(Key key, List<String> acceptedAnswers) {
        return switch (key.type()) {
            case "mcq_single", "mcq_multi" -> String.join("; ", correctTexts(key).stream().sorted().toList());
            case "numeric" -> key.numericAnswer().stripTrailingZeros().toPlainString()
                    + (key.tolerance() != null && key.tolerance().signum() > 0
                            ? " (within " + key.tolerance().stripTrailingZeros().toPlainString() + ")" : "");
            case "short_answer" -> acceptedAnswers.isEmpty() ? "Marked by your teacher" : acceptedAnswers.get(0);
            default -> "Marked by your teacher";
        };
    }
}
