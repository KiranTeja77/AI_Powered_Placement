package com.placewise.api.coding;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Request and response shapes for coding practice. Hidden tests appear only in the authoring shapes. */
public final class CodingDtos {

    private CodingDtos() {}

    // --- A student ---

    public record ProblemRow(UUID id, String title, String difficulty, List<String> topics, boolean solved,
            boolean attempted) {}

    public record ProblemList(List<ProblemRow> items, int total, int solved, int streakDays) {}

    public record SampleTest(int position, String input, String expectedOutput, String explanation) {}

    public record ProblemDetail(UUID id, String title, String statement, List<String> constraints,
            String difficulty, List<String> topics, Map<String, String> starterCode, List<SampleTest> sampleTests,
            String similarUrl, int timeLimitMs, Map<String, Integer> timeLimitsMs, boolean solved) {}

    public record RunRequest(
            @NotBlank String language,
            @NotBlank @Size(max = 65_536) String code) {}

    /** One sample test from a run: the student may see all of it. */
    public record SampleResult(int position, String label, String verdict, int timeMs, String input,
            String expectedOutput, String actualOutput) {}

    public record RunResponse(String verdict, int passed, int total, List<SampleResult> results) {}

    /** One test from a submission. Hidden tests carry no input or output, only whether they passed. */
    public record TestOutcome(int position, String label, String verdict, int timeMs) {}

    public record SubmitResponse(UUID id, String verdict, int passed, int total, Integer runtimeMs,
            List<TestOutcome> results) {}

    public record SubmissionRow(UUID id, String language, String verdict, int passed, int total, Integer runtimeMs,
            Instant createdAt) {}

    public record SubmissionDetail(UUID id, UUID problemId, String language, String code, String verdict, int passed,
            int total, Integer runtimeMs, Instant createdAt, List<TestOutcome> results) {}

    public record Tally(int solved, int total) {}

    public record TopicTally(String topic, int solved, int total) {}

    public record CodingStats(int solved, int total, int streakDays, Map<String, Tally> byDifficulty,
            List<TopicTally> byTopic) {}

    // --- Faculty and admin ---

    public record TestInput(
            boolean sample,
            @NotNull @Size(max = 20_000) String input,
            @NotBlank @Size(max = 20_000) String output,
            @Size(max = 500) String explanation) {}

    public record ProblemRequest(
            @NotBlank @Size(max = 120) String title,
            @NotBlank @Size(max = 8_000) String statement,
            @Size(max = 2_000) String constraints,
            @NotBlank String difficulty,
            @NotEmpty @Size(max = 6) List<@NotBlank @Size(max = 40) String> topics,
            @Size(max = 300) String similarUrl,
            @NotBlank String status,
            @NotEmpty @Size(max = 40) List<@Valid TestInput> tests) {}

    public record AdminProblemRow(UUID id, String title, String difficulty, List<String> topics, String status,
            String source, int sampleTests, int hiddenTests, int submissions, boolean editable) {}

    public record AdminTest(int position, boolean sample, String input, String output, String explanation) {}

    public record AdminProblemDetail(UUID id, String title, String statement, String constraints, String difficulty,
            List<String> topics, String similarUrl, String status, String source, boolean editable,
            List<AdminTest> tests) {}

    public record AdminSubmissionRow(UUID id, String studentName, String studentEmail, UUID problemId,
            String problemTitle, String language, String verdict, int passed, int total, Instant createdAt) {}

    public record AdminSubmissionPage(List<AdminSubmissionRow> items, int total, int page, int size) {}

    /** One submission with the code, for an admin. The student sees their own through {@code SubmissionDetail}. */
    public record AdminSubmissionDetail(UUID id, String studentName, String studentEmail, String rollNo, UUID problemId,
            String problemTitle, String language, String code, String verdict, int passed, int total, Integer runtimeMs,
            Instant createdAt) {}
}
