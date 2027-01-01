package com.placewise.api.assessment;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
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

    /**
     * How a test is proctored. {@code level} is "off", "basic" (full screen, tab switches, blocked copy and
     * paste) or "strict" (basic plus a camera check in the browser). The three flags before it are what older
     * tests stored; they are kept in step with the level. Alerts are signals for review, not proof.
     */
    record ProctoringDto(Boolean fullScreenRequired, Boolean tabSwitchLogging, Boolean cameraRequired,
            Boolean microphoneRequired, @Min(1) @Max(20) Integer warningThreshold,
            @Pattern(regexp = "off|basic|strict") String level, Boolean autoSubmit, Boolean allowBasicFallback) {

        /** Anything left out counts as off (or 5 warnings), so an older client and a newer one both work. */
        public ProctoringDto {
            boolean camera = Boolean.TRUE.equals(cameraRequired);
            boolean screen = Boolean.TRUE.equals(fullScreenRequired) || Boolean.TRUE.equals(tabSwitchLogging);
            if (level == null) {
                level = camera ? "strict" : screen ? "basic" : "off";
            }
            fullScreenRequired = !level.equals("off");
            tabSwitchLogging = !level.equals("off");
            cameraRequired = level.equals("strict");
            microphoneRequired = Boolean.TRUE.equals(microphoneRequired);
            warningThreshold = warningThreshold == null ? 5 : warningThreshold;
            autoSubmit = Boolean.TRUE.equals(autoSubmit);
            allowBasicFallback = Boolean.TRUE.equals(allowBasicFallback);
        }

        public ProctoringDto(boolean fullScreenRequired, boolean tabSwitchLogging, boolean cameraRequired,
                boolean microphoneRequired, int warningThreshold) {
            this(fullScreenRequired, tabSwitchLogging, cameraRequired, microphoneRequired, warningThreshold, null,
                    false, false);
        }
    }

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
