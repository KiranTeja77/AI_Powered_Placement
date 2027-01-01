package com.placewise.api.assessment;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Request and response shapes of the faculty question bank. */
final class QuestionDtos {

    private QuestionDtos() {}

    record OptionDto(@NotNull @Size(max = 500) String text, boolean correct) {}

    record TestCaseDto(@NotNull @Size(max = 2000) String input, @NotNull @Size(max = 2000) String expected) {}

    /** Type-specific fields are checked in {@link QuestionService}, because they depend on the type. */
    record QuestionRequest(
            @NotBlank String type,
            @NotBlank @Size(min = 10, max = 4000) String text,
            @NotBlank @Size(max = 80) String topic,
            /** Null means every department. */
            UUID departmentId,
            @NotBlank String difficulty,
            @NotNull BigDecimal marks,
            @NotBlank @Size(min = 10, max = 2000) String explanation,
            @Size(max = 10) List<@jakarta.validation.Valid OptionDto> options,
            BigDecimal numericAnswer,
            BigDecimal tolerance,
            @Size(max = 20) List<@Size(max = 500) String> acceptedAnswers,
            @Size(max = 30) List<@jakarta.validation.Valid TestCaseDto> testCases,
            /** draft, in_review, approved or retired; approved when left out. */
            String status,
            /** A coding question can point at a practice problem; the student's submissions are its answer. */
            UUID problemId) {}

    /** One line of the question bank list. */
    record QuestionRow(UUID id, String text, String topic, String department, String difficulty, String type,
            BigDecimal marks, String status, String source, boolean editable, int usedIn,
            /** The practice problem a coding question points at, if any. */
            UUID problemId) {}

    record QuestionDetail(UUID id, String type, String text, String topic, UUID departmentId, String department,
            String difficulty, BigDecimal marks, String explanation, List<OptionDto> options,
            BigDecimal numericAnswer, BigDecimal tolerance, List<String> acceptedAnswers,
            List<TestCaseDto> testCases, String status, String source, boolean editable, int usedIn,
            Instant updatedAt, UUID problemId, String problemTitle) {}
}
