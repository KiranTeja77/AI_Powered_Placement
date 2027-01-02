package com.placewise.api.roadmap;

import com.placewise.api.feature.FeatureService;
import com.placewise.api.resume.AiServiceClient;
import com.placewise.api.resume.AiServiceClient.AiUnavailableException;
import com.placewise.api.resume.AiServiceClient.Health;
import com.placewise.api.resume.AiServiceClient.NotesCall;
import com.placewise.api.resume.AiServiceClient.RoadmapNotesResult;
import com.placewise.api.resume.LlmQuota;
import com.placewise.api.roadmap.RoadmapDtos.Notes;
import com.placewise.api.roadmap.RoadmapDtos.WeekTip;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Optional Gemini notes on a roadmap. The plan itself never depends on them: without a key, a quota
 * or a working analyzer the roadmap is the same, and the card for the notes is simply absent.
 */
@Component
class NotesService {

    /** What asking for notes produced. `notes` is set only when the analyzer answered with something usable. */
    record Outcome(String status, Notes notes) {}

    private final FeatureService features;
    private final AiServiceClient ai;
    private final LlmQuota quota;
    private final JsonMapper json;

    NotesService(FeatureService features, AiServiceClient ai, LlmQuota quota, JsonMapper json) {
        this.features = features;
        this.ai = ai;
        this.quota = quota;
        this.json = json;
    }

    /** Notes are offered when their flag is on (it depends on the advisor) and the model is configured. */
    boolean available(UUID student) {
        if (!features.isOn("learning.ai_plan")) {
            return false;
        }
        Health health = ai.health();
        return health != null && health.llmEnabled();
    }

    int left(UUID student) {
        return quota.left(student);
    }

    Notes read(String stored, Instant at) {
        Notes saved = json.readValue(stored, Notes.class);
        return new Notes(saved.summary(), saved.weekTips(), saved.dropped(), at);
    }

    String write(Notes notes) {
        return json.writeValueAsString(notes);
    }

    /** Asks for notes on these tasks. Counts against the daily allowance only when the model answered. */
    Outcome generate(UUID student, NotesCall call) {
        quota.check(student);
        RoadmapNotesResult result;
        try {
            result = ai.roadmapNotes(call);
        } catch (AiUnavailableException e) {
            return new Outcome("unavailable", null);
        }
        if (!"ok".equals(result.status())) {
            return new Outcome(result.status(), null);
        }
        quota.record(student);
        List<WeekTip> tips = result.weekTips() == null ? List.of()
                : result.weekTips().stream().map(t -> new WeekTip(t.week(), t.tip())).toList();
        if (result.summary() == null && tips.isEmpty()) {
            // Every piece failed a check: nothing worth showing, but the call was made and counted.
            return new Outcome("nothing_usable", null);
        }
        return new Outcome("ok", new Notes(result.summary(), tips, result.dropped(), null));
    }
}
