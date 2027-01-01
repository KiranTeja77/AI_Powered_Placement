package com.placewise.api.assessment;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Request and response shapes of the faculty assessment builder. */
final class AssessmentDtos {

    private AssessmentDtos() {}

    record SectionDto(@NotBlank @Size(max = 64) String id, @NotBlank @Size(max = 80) String name) {}

    record PickedQuestion(@NotNull UUID questionId, @NotBlank @Size(max = 64) String sectionId,
            @NotNull BigDecimal marks) {}

    /** The settings the proctoring phase will read. Stored now, enforced later. */
    record ProctoringDto(boolean fullScreenRequired, boolean tabSwitchLogging, boolean cameraRequired,
            boolean microphoneRequired, @Min(1) @Max(10) int warningThreshold) {}

    record AssessmentRequest(
            @NotBlank @Size(min = 3, max = 120) String title,
            @NotBlank String track,
            /** Null means every department. */
            UUID departmentId,
            @Min(5) @Max(300) int durationMinutes,
            @NotNull BigDecimal totalMarks,
            @NotNull Instant startsAt,
            @NotNull Instant endsAt,
            @NotEmpty @Size(max = 12) List<@Valid SectionDto> sections,
            @NotNull @Size(max = 100) List<@Valid PickedQuestion> questions,
            @NotNull @Valid ProctoringDto proctoring,
            @Min(1) @Max(10) Integer maxAttempts) {}

    record AssessmentRow(UUID id, String title, String track, String department, Instant startsAt, Instant endsAt,
            int durationMinutes, int questionCount, BigDecimal totalMarks, boolean published, int attempts) {}

    record QuestionInAssessment(UUID questionId, String text, String topic, String type, String sectionId,
            BigDecimal marks) {}

    record AssessmentDetail(UUID id, String title, String track, UUID departmentId, String department,
            int durationMinutes, BigDecimal totalMarks, Instant startsAt, Instant endsAt, List<SectionDto> sections,
            List<QuestionInAssessment> questions, ProctoringDto proctoring, int maxAttempts, boolean published,
            int attempts, boolean editable) {}

    /** A student's attempt as the teacher sees it in the list. */
    record AttemptRow(UUID id, String studentName, String rollNo, int attemptNo, String status, Instant startedAt,
            Instant submittedAt, BigDecimal score, BigDecimal maxScore, int pendingCount) {}

    /** A short answer waiting for marks. */
    record PendingAnswer(UUID attemptId, UUID questionId, String studentName, String rollNo, String questionText,
            List<String> response, List<String> acceptedAnswers, BigDecimal marks, String explanation) {}

    record MarksRequest(@NotNull @Min(0) BigDecimal awarded) {}
}
