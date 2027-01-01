package com.placewise.api.assessment;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * What proctoring sends and shows. An event is only a type, a time and a question number: no video, image,
 * text the student typed or anything else from their screen is ever part of one.
 */
final class ProctoringDtos {

    private ProctoringDtos() {}

    /** What a student agreed to and what their camera said, sent with "start". Both are optional. */
    record StartRequest(Boolean consent, @Pattern(regexp = "ok|denied") String camera) {}

    record SessionRequest(@NotNull UUID sessionId) {}

    record EventRequest(
            @NotBlank @Pattern(regexp = "[a-z_]{3,24}") String type,
            @Min(1) @Max(1000) Integer questionNo) {}

    /** Where a student's attempt stands: the warnings shown so far and whether it is still open. */
    record EventResult(boolean counted, int warnings, int warningLimit, boolean autoSubmitted, String status) {}

    record Heartbeat(boolean active, String status, Instant deadlineAt, Instant serverNow, int warnings) {}

    record ExemptionRequest(
            @NotBlank @Size(max = 254) String studentEmail,
            @Min(0) @Max(180) int extraMinutes,
            boolean noCamera,
            @Size(max = 200) String note) {}

    record Exemption(UUID studentId, String studentName, String studentEmail, int extraMinutes, boolean noCamera,
            String note, Instant createdAt) {}

    /** One line of the teacher's list of attempts with events. */
    record ProctorAttemptRow(UUID id, UUID assessmentId, String assessmentTitle, String studentName, String rollNo,
            String level, int warnings, int warningLimit, int eventCount, boolean autoSubmitted, boolean exempt,
            String status, String outcome, Instant startedAt) {}

    record ProctorEvent(UUID id, String type, Instant at, Integer questionNo, boolean counted) {}

    record ProctorAttemptDetail(ProctorAttemptRow attempt, String autoReason, String note, List<ProctorEvent> events,
            Map<String, Integer> countsByType) {}

    record ReviewRequest(
            @NotBlank @Pattern(regexp = "no_issue|needs_discussion|escalate") String outcome,
            @Size(max = 1000) String note) {}

    /** What a student sees of their own attempt once it is over. */
    record MyEvents(String level, int warnings, int warningLimit, boolean autoSubmitted, List<ProctorEvent> events) {}
}
