package com.placewise.api.roadmap;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

final class RoadmapDtos {

    private RoadmapDtos() {}

    record SetupRequest(@NotNull @Min(2) @Max(40) Integer weeklyHours, LocalDate targetDate) {}

    record TaskDone(@NotNull Boolean done) {}

    record TaskLink(String title, String url, boolean internal) {}

    record TaskView(UUID id, String kind, String ref, String title, String reason, String priority, int minutes,
            List<TaskLink> links, String status, String doneBy, Instant doneAt, Integer movedFrom) {}

    record WeekView(int week, LocalDate startsOn, boolean current, int plannedMinutes, int doneMinutes,
            int taskCount, int doneCount, List<TaskView> tasks) {}

    record Settings(int weeklyHours, LocalDate targetDate, LocalDate startsOn, int currentWeek, int totalWeeks) {}

    record WeekTip(int week, String tip) {}

    /** What Gemini said about the plan. Every skill, problem and test it names is in the plan. */
    record Notes(String summary, List<WeekTip> weekTips, int dropped, Instant at) {}

    record RoadmapView(boolean configured, Settings settings, List<WeekView> weeks, int doneCount, int taskCount,
            int unscheduled, boolean outdated, Notes notes, boolean notesAvailable, int notesLeftToday) {

        static RoadmapView none() {
            return new RoadmapView(false, null, List.of(), 0, 0, 0, false, null, false, 0);
        }
    }

    /** status: ok, disabled, unavailable, rate_limited, nothing_usable or nothing_to_note. */
    record NotesAnswer(String status, RoadmapView view) {}

    record Recommendation(UUID taskId, String kind, String title, String reason, String priority, int minutes,
            int week, boolean overdue, String to) {}
}
