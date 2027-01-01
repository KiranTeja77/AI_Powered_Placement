package com.placewise.api.coding;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

/** Every rule that turns what a program did into a verdict. */
class GraderTest {

    private static RunOutcome ran(String stdout) {
        return new RunOutcome(false, false, false, 0, stdout, "", 10);
    }

    @Test
    void matchingOutputIsAccepted() {
        assertThat(Grader.grade(ran("5\n"), "5", Language.PYTHON)).isEqualTo(Verdict.ACCEPTED);
    }

    @Test
    void trailingWhitespaceOnEveryLineAndBlankLinesAtTheEndAreIgnored() {
        assertThat(Grader.sameOutput("1 2   \n3\t\n\n\n", "1 2\n3")).isTrue();
        assertThat(Grader.sameOutput("1 2\r\n3\r\n", "1 2\n3\n")).isTrue();
    }

    @Test
    void leadingWhitespaceAndInnerBlankLinesStillMatter() {
        assertThat(Grader.sameOutput(" 1", "1")).isFalse();
        assertThat(Grader.sameOutput("1\n\n2", "1\n2")).isFalse();
    }

    @Test
    void differentOutputIsWrongAnswer() {
        assertThat(Grader.grade(ran("6"), "5", Language.PYTHON)).isEqualTo(Verdict.WRONG_ANSWER);
        assertThat(Grader.grade(ran(""), "5", Language.PYTHON)).isEqualTo(Verdict.WRONG_ANSWER);
    }

    @Test
    void aTimeoutIsTimeLimitExceededEvenWithPartialOutput() {
        RunOutcome slow = new RunOutcome(false, true, false, null, "5", "", 2100);
        assertThat(Grader.grade(slow, "5", Language.CPP)).isEqualTo(Verdict.TIME_LIMIT);
    }

    @Test
    void aNonZeroExitIsARuntimeErrorEvenIfTheOutputMatches() {
        RunOutcome crashed = new RunOutcome(false, false, false, 1, "5", "Traceback", 10);
        assertThat(Grader.grade(crashed, "5", Language.PYTHON)).isEqualTo(Verdict.RUNTIME_ERROR);
        RunOutcome killed = new RunOutcome(false, false, false, 137, "", "", 10);
        assertThat(Grader.grade(killed, "5", Language.JAVA)).isEqualTo(Verdict.RUNTIME_ERROR);
    }

    @Test
    void printingTooMuchIsARuntimeError() {
        RunOutcome flood = new RunOutcome(false, false, true, 0, "x".repeat(10), "", 10);
        assertThat(Grader.grade(flood, "x", Language.PYTHON)).isEqualTo(Verdict.RUNTIME_ERROR);
    }

    @Test
    void aFailedCompileIsACompileErrorAndComesFirst() {
        RunOutcome broken = new RunOutcome(true, false, false, null, "", "", 0);
        assertThat(Grader.grade(broken, "5", Language.CPP)).isEqualTo(Verdict.COMPILE_ERROR);
    }

    @Test
    void javaRunsFromSourceSoItsCompileErrorIsRecognisedFromTheErrorOutput() {
        RunOutcome broken = new RunOutcome(false, false, false, 1, "",
                "Main.java:1: error: illegal start of expression\n1 error\nerror: compilation failed\n", 400);
        assertThat(Grader.grade(broken, "5", Language.JAVA)).isEqualTo(Verdict.COMPILE_ERROR);
        // the same words from another language are just a runtime error
        assertThat(Grader.grade(broken, "5", Language.PYTHON)).isEqualTo(Verdict.RUNTIME_ERROR);
    }

    @Test
    void theSubmissionVerdictIsTheFirstFailureAndACompileErrorBeatsEverything() {
        assertThat(Grader.overall(List.of(Verdict.ACCEPTED, Verdict.ACCEPTED))).isEqualTo(Verdict.ACCEPTED);
        assertThat(Grader.overall(List.of(Verdict.ACCEPTED, Verdict.WRONG_ANSWER, Verdict.TIME_LIMIT)))
                .isEqualTo(Verdict.WRONG_ANSWER);
        assertThat(Grader.overall(List.of(Verdict.RUNTIME_ERROR, Verdict.COMPILE_ERROR)))
                .isEqualTo(Verdict.COMPILE_ERROR);
    }
}
