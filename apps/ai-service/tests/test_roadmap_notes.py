"""Roadmap notes: the model is faked, because what matters is how its answer is checked."""

import logging

import pytest
from fastapi.testclient import TestClient

from app.data import load_data
from app.llm.provider import LlmError
from app.llm.roadmap_notes import mentioned_skills, roadmap_notes
from app.llm.state import set_active_provider
from app.main import app
from app.schemas import ModelNotes, ModelWeekTip, NotesTask, RoadmapNotesRequest

TAXONOMY, _ = load_data()


def task(tid: str, week: int, kind: str, title: str, skill_id: str | None = None) -> NotesTask:
    return NotesTask(id=tid, week=week, kind=kind, title=title, skill_id=skill_id)


def plan() -> RoadmapNotesRequest:
    return RoadmapNotesRequest(
        weekly_hours=6,
        tasks=[
            task("t1", 1, "learn", "Learn Docker", "docker"),
            task("t2", 1, "practice", "Solve Two Sum"),
            task("t3", 2, "learn", "Learn SQL", "sql"),
            task("t4", 2, "mock_test", "Take a mock test: Database management"),
        ],
    )


class FakeProvider:
    name = "Fake"
    model = "fake-1"

    def __init__(self, notes: ModelNotes | None = None, error: LlmError | None = None) -> None:
        self.notes = notes
        self.error = error
        self.prompts: list[str] = []

    def generate_json(self, system: str, prompt: str, schema: type) -> ModelNotes:
        self.prompts.append(prompt)
        if self.error:
            raise self.error
        assert self.notes is not None
        return self.notes


def good() -> ModelNotes:
    return ModelNotes(
        summary="Two weeks: containers first, then databases.",
        summary_task_ids=["t1", "t3"],
        tips=[
            ModelWeekTip(
                week=1, tip="Finish Docker before the practice problem.", task_ids=["t1", "t2"]
            ),
            ModelWeekTip(week=2, tip="Write a few SQL queries by hand.", task_ids=["t3"]),
        ],
    )


def run(notes: ModelNotes):
    return roadmap_notes(plan(), FakeProvider(notes), TAXONOMY)


def test_a_clean_answer_is_kept_whole():
    out = run(good())
    assert out.status == "ok"
    assert out.summary == "Two weeks: containers first, then databases."
    assert [t.week for t in out.week_tips] == [1, 2]
    assert out.dropped == 0


def test_no_provider_means_disabled():
    assert roadmap_notes(plan(), None, TAXONOMY).status == "disabled"


@pytest.mark.parametrize(
    ("kind", "status"), [("rate_limited", "rate_limited"), ("unavailable", "unavailable")]
)
def test_model_failures_return_nothing(kind: str, status: str):
    out = roadmap_notes(plan(), FakeProvider(error=LlmError(kind)), TAXONOMY)
    assert out.status == status
    assert out.summary is None
    assert out.week_tips == []


def test_a_tip_about_a_skill_outside_its_week_is_dropped():
    notes = good()
    notes.tips[0].tip = "Learn Kubernetes after Docker."
    out = run(notes)
    assert [t.week for t in out.week_tips] == [2]
    assert out.drop_reasons == {"tip_skill_not_in_plan": 1}


def test_a_tip_may_not_name_a_skill_from_another_week():
    notes = good()
    notes.tips[0].tip = "Start early, SQL comes next."
    out = run(notes)
    assert out.drop_reasons == {"tip_skill_not_in_plan": 1}


def test_the_summary_may_name_any_skill_of_the_plan_but_no_other():
    notes = good()
    notes.summary = "Docker and SQL first, then React."
    out = run(notes)
    assert out.summary is None
    assert out.drop_reasons == {"summary_skill_not_in_plan": 1}


def test_unknown_task_ids_drop_the_piece():
    notes = good()
    notes.tips[1].task_ids = ["t3", "t99"]
    notes.summary_task_ids = ["nope"]
    out = run(notes)
    assert out.summary is None
    assert [t.week for t in out.week_tips] == [1]
    assert out.drop_reasons == {"summary_unknown_task": 1, "tip_unknown_task": 1}


def test_task_ids_must_belong_to_the_tips_week():
    notes = good()
    notes.tips[0].task_ids = ["t3"]
    assert run(notes).drop_reasons == {"tip_unknown_task": 1}


def test_a_tip_for_a_week_with_no_tasks_is_dropped():
    notes = good()
    notes.tips.append(ModelWeekTip(week=5, tip="Rest.", task_ids=["t1"]))
    assert run(notes).drop_reasons == {"tip_unknown_week": 1}


def test_one_tip_per_week():
    notes = good()
    notes.tips.append(ModelWeekTip(week=1, tip="Another tip.", task_ids=["t1"]))
    out = run(notes)
    assert len(out.week_tips) == 2
    assert out.drop_reasons == {"tip_duplicate_week": 1}


@pytest.mark.parametrize(
    ("text", "reason"),
    [
        ("See https://example.com for Docker.", "link"),
        ("Read www.docker.com first.", "link"),
        ("You will love this!", "tone"),
        ("", "length"),
        ("x" * 400, "length"),
    ],
)
def test_links_tone_and_length_are_checked(text: str, reason: str):
    notes = good()
    notes.tips[0].tip = text
    assert run(notes).drop_reasons == {f"tip_{reason}": 1}


def test_skill_names_match_whole_words_and_aliases_only():
    assert mentioned_skills("Learn Postgres and Git commands.", TAXONOMY) == {"postgresql", "git"}
    assert "git" not in mentioned_skills("Digital logic and gitanjali.", TAXONOMY)
    assert mentioned_skills("Docker Compose helps.", TAXONOMY) == {"docker"}


def test_an_empty_plan_calls_nothing():
    provider = FakeProvider(good())
    out = roadmap_notes(RoadmapNotesRequest(tasks=[], weekly_hours=6), provider, TAXONOMY)
    assert out.status == "ok"
    assert provider.prompts == []


def test_the_prompt_holds_the_plan_only():
    provider = FakeProvider(good())
    roadmap_notes(plan(), provider, TAXONOMY)
    assert "Learn Docker" in provider.prompts[0]
    assert set(provider.prompts[0]) >= set("t1")


def test_the_model_failure_is_logged_without_content(caplog: pytest.LogCaptureFixture):
    with caplog.at_level(logging.DEBUG):
        roadmap_notes(plan(), FakeProvider(error=LlmError("unavailable")), TAXONOMY)
    text = " ".join(r.getMessage() for r in caplog.records)
    assert "Learn Docker" not in text


def test_the_endpoint_answers_disabled_without_a_model():
    set_active_provider(None)
    body = {
        "weekly_hours": 6,
        "tasks": [{"id": "t1", "week": 1, "kind": "learn", "title": "Learn Docker"}],
    }
    res = TestClient(app).post("/roadmap-notes", json=body)
    assert res.status_code == 200
    assert res.json()["status"] == "disabled"


def test_the_endpoint_runs_the_checks():
    set_active_provider(FakeProvider(good()))
    try:
        body = plan().model_dump(mode="json")
        res = TestClient(app).post("/roadmap-notes", json=body)
    finally:
        set_active_provider(None)
    assert res.status_code == 200
    assert res.json()["summary"].startswith("Two weeks")
    assert len(res.json()["week_tips"]) == 2
