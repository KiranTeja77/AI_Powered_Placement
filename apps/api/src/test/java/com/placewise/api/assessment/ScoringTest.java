package com.placewise.api.assessment;

import static org.assertj.core.api.Assertions.assertThat;

import com.placewise.api.assessment.Scoring.Grade;
import com.placewise.api.assessment.Scoring.Key;
import com.placewise.api.assessment.Scoring.Option;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The marking rules, with no database. */
class ScoringTest {

    private static final BigDecimal TWO = BigDecimal.valueOf(2);

    private static Key choice(String type, String... correct) {
        List<String> right = List.of(correct);
        List<Option> options = List.of("A", "B", "C", "D").stream().map(t -> new Option(t, right.contains(t))).toList();
        return new Key(type, TWO, options, null, null);
    }

    private static Key numeric(String answer, String tolerance) {
        return new Key("numeric", TWO, List.of(), new BigDecimal(answer),
                tolerance == null ? null : new BigDecimal(tolerance));
    }

    @Test
    void aSingleChoiceGetsFullMarksOrNone() {
        assertThat(Scoring.grade(choice("mcq_single", "B"), List.of("B"))).isEqualTo(new Grade(true, TWO));
        assertThat(Scoring.grade(choice("mcq_single", "B"), List.of("C"))).isEqualTo(new Grade(false, BigDecimal.ZERO));
        assertThat(Scoring.grade(choice("mcq_single", "B"), List.of("B", "C")).correct()).isFalse();
    }

    @Test
    void severalChoicesNeedExactlyTheRightSet() {
        Key key = choice("mcq_multi", "A", "C");
        assertThat(Scoring.grade(key, List.of("C", "A")).correct()).isTrue();
        // One missing, or one extra, is wrong: there is no partial or negative marking.
        assertThat(Scoring.grade(key, List.of("A")).correct()).isFalse();
        assertThat(Scoring.grade(key, List.of("A", "C", "D")).correct()).isFalse();
        assertThat(Scoring.grade(key, List.of("A", "A")).correct()).isFalse();
    }

    @Test
    void aNumberIsRightWithinItsToleranceAndNotOutsideIt() {
        Key key = numeric("10", "0.5");
        assertThat(Scoring.grade(key, List.of("10.5")).correct()).isTrue();
        assertThat(Scoring.grade(key, List.of(" 9.5 ")).correct()).isTrue();
        assertThat(Scoring.grade(key, List.of("10.51")).correct()).isFalse();
        assertThat(Scoring.grade(numeric("10", null), List.of("10.0")).correct()).isTrue();
        assertThat(Scoring.grade(numeric("10", null), List.of("10.1")).correct()).isFalse();
    }

    @Test
    void textThatIsNotANumberIsWrongNotAnError() {
        assertThat(Scoring.grade(numeric("10", null), List.of("ten")).correct()).isFalse();
    }

    @Test
    void aShortAnswerIsLeftForATeacherToMark() {
        Key key = new Key("short_answer", TWO, List.of(), null, null);
        Grade grade = Scoring.grade(key, List.of("a stack"));
        assertThat(grade.pending()).isTrue();
        assertThat(grade.correct()).isNull();
    }

    @Test
    void anEmptyAnswerIsZeroEvenForAShortAnswer() {
        Key key = new Key("short_answer", TWO, List.of(), null, null);
        assertThat(Scoring.grade(key, List.of())).isEqualTo(new Grade(false, BigDecimal.ZERO));
        assertThat(Scoring.grade(key, List.of("   "))).isEqualTo(new Grade(false, BigDecimal.ZERO));
        assertThat(Scoring.grade(choice("mcq_single", "B"), null).awarded()).isEqualByComparingTo("0");
    }

    @Test
    void theCorrectAnswerIsDescribedForReview() {
        assertThat(Scoring.describeCorrect(choice("mcq_multi", "C", "A"), List.of())).isEqualTo("A; C");
        assertThat(Scoring.describeCorrect(numeric("10", "0.5"), List.of())).isEqualTo("10 (within 0.5)");
        assertThat(Scoring.describeCorrect(new Key("short_answer", TWO, List.of(), null, null), List.of("stack")))
                .isEqualTo("stack");
    }
}
