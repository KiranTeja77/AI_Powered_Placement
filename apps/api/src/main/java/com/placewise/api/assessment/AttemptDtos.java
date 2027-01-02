package com.placewise.api.assessment;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** What a student sees and sends while taking and reviewing tests. No field here reveals an answer key. */
final class AttemptDtos {

    private AttemptDtos() {}

    /**
     * Status is one of upcoming, available, in_progress, completed or closed (the window passed and no
     * attempt was made). {@code attemptId} is the open attempt, or the latest finished one.
     */
    record StudentAssessment(UUID id, String title, String track, String status, Instant startsAt, Instant endsAt,
            int durationMinutes, int questionCount, BigDecimal totalMarks, int maxAttempts, int attemptsUsed,
            UUID attemptId) {}

    record StudentAssessmentDetail(UUID id, String title, String track, String status, Instant startsAt,
            Instant endsAt, int durationMinutes, int questionCount, BigDecimal totalMarks, int maxAttempts,
            int attemptsUsed, UUID attemptId, AssessmentDtos.ProctoringDto proctoring, List<String> sections) {}

    /** A coding question carries the practice problem the student solves; both are null otherwise. */
    record TakeQuestion(UUID id, String prompt, String type, List<String> options, BigDecimal marks,
            String section, UUID problemId, String problemTitle) {}

    record SavedAnswer(UUID questionId, List<String> values, boolean flagged) {}

    /**
     * How an attempt is being proctored: "off", "basic" or "strict" (the level it was really taken at, which
     * can be lower than the test's when the camera was not used), the warnings shown so far and the limit.
     */
    record ProctoringState(String level, int warnings, int warningLimit, boolean autoSubmit, boolean exempt,
            boolean cameraFallback) {}

    /** Everything the test player needs, including after a refresh. */
    record AttemptView(UUID attemptId, UUID assessmentId, String title, int attemptNo, String status,
            Instant startedAt, Instant deadlineAt, Instant serverNow, List<TakeQuestion> questions,
            List<SavedAnswer> answers, ProctoringState proctoring) {}

    record AnswerRequest(@NotNull @Size(max = 20) List<@Size(max = 2000) String> values, boolean flagged) {}

    record SubmitResult(UUID attemptId, String status, BigDecimal score, BigDecimal maxScore, int pendingCount) {}

    record TopicScore(String topic, int correct, int total) {}

    record AnswerReview(UUID questionId, String prompt, String type, String yourAnswer, String correctAnswer,
            Boolean correct, BigDecimal awarded, BigDecimal marks, String explanation) {}

    record RecommendedPractice(String topic, String reason, String to) {}

    record AttemptResult(UUID attemptId, UUID assessmentId, String assessmentTitle, BigDecimal score,
            BigDecimal maxScore, int pendingCount, int accuracyPercent, long timeSpentSeconds, boolean autoSubmitted,
            List<TopicScore> topics, List<AnswerReview> answers, List<RecommendedPractice> recommended) {}

    record ProgressPoint(Instant at, int percent) {}

    record TopicProgress(String topic, int latestPercent, Integer changePoints, int attempts, Instant lastActivityAt,
            List<ProgressPoint> history) {}

    record ScoreSummary(String assessmentTitle, int percent, Instant at, UUID attemptId) {}
}
