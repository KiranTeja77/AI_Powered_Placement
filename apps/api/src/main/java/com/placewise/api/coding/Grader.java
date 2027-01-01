package com.placewise.api.coding;

import java.util.List;

/**
 * Turns what a program did into a verdict. Pure functions, so every rule has a unit test.
 *
 * <p>Output is compared line by line with trailing whitespace trimmed on each line, and blank lines at
 * the end ignored. Leading whitespace and blank lines in the middle still matter.
 */
public final class Grader {

    private Grader() {}

    /** The verdict for one test. The order of the checks is the order of precedence. */
    public static Verdict grade(RunOutcome run, String expected, Language language) {
        if (run.compileFailed() || isJavaCompileFailure(run, language)) {
            return Verdict.COMPILE_ERROR;
        }
        if (run.timedOut()) {
            return Verdict.TIME_LIMIT;
        }
        if (run.outputLimitHit()) {
            return Verdict.RUNTIME_ERROR;
        }
        if (run.exitCode() == null || run.exitCode() != 0) {
            return Verdict.RUNTIME_ERROR;
        }
        return sameOutput(run.stdout(), expected) ? Verdict.ACCEPTED : Verdict.WRONG_ANSWER;
    }

    /**
     * Java runs straight from the source file, so a compile error looks like a failed run whose error
     * output says the compilation failed. Python and JavaScript have no compile step to fail.
     */
    static boolean isJavaCompileFailure(RunOutcome run, Language language) {
        return language == Language.JAVA && run.exitCode() != null && run.exitCode() != 0
                && run.stderr() != null && run.stderr().contains("error: compilation failed");
    }

    /** True when both texts are the same after trimming trailing whitespace from every line. */
    public static boolean sameOutput(String actual, String expected) {
        return normalise(actual).equals(normalise(expected));
    }

    static String normalise(String text) {
        if (text == null) {
            return "";
        }
        List<String> lines = text.replace("\r\n", "\n").replace('\r', '\n').lines()
                .map(Grader::stripTrailing).toList();
        int end = lines.size();
        while (end > 0 && lines.get(end - 1).isEmpty()) {
            end--;
        }
        return String.join("\n", lines.subList(0, end));
    }

    private static String stripTrailing(String line) {
        int end = line.length();
        while (end > 0 && Character.isWhitespace(line.charAt(end - 1))) {
            end--;
        }
        return line.substring(0, end);
    }

    /**
     * The verdict for a whole submission: a compile error if there was one (it ends the run), otherwise
     * the first test that did not pass, otherwise accepted.
     */
    public static Verdict overall(List<Verdict> perTest) {
        if (perTest.contains(Verdict.COMPILE_ERROR)) {
            return Verdict.COMPILE_ERROR;
        }
        return perTest.stream().filter(v -> v != Verdict.ACCEPTED).findFirst().orElse(Verdict.ACCEPTED);
    }
}
