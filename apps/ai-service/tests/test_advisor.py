"""The career advisor: the model is faked, because what matters is how its answer is checked."""

import json
import logging
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.data import load_data
from app.llm.advisor import prepare, recommend_roles, scrub
from app.llm.provider import GeminiProvider, LlmError
from app.llm.state import set_active_provider
from app.main import app
from app.schemas import (
    AdviceSkill,
    ModelAdvice,
    ModelReason,
    ModelRecommendation,
    RecommendRolesRequest,
)

SNIPPET = "Built a REST API with Node.js and MySQL used by 300 students."
EMAIL_SNIPPET = "Reach me at rahul.verma@example.com or +91 98450 12345 about the Node.js project."


def request() -> RecommendRolesRequest:
    return RecommendRolesRequest(
        skills=[
            AdviceSkill(
                id="nodejs", name="Node.js", strength=1.0, grade="applied", snippets=[SNIPPET]
            ),
            AdviceSkill(id="mysql", name="MySQL", strength=0.5, grade="listed", snippets=[]),
            AdviceSkill(
                id="python", name="Python", strength=1.0, grade="applied", snippets=[EMAIL_SNIPPET]
            ),
        ],
        sections=["skills", "projects"],
    )


def reason(
    ids: list[str], quote: str = "REST API with Node.js", text: str = "Used it."
) -> ModelReason:
    return ModelReason(text=text, skill_ids=ids, quote=quote)


def rec(
    role: str = "backend-developer",
    reasons: list[ModelReason] | None = None,
    title: str = "Backend",
) -> ModelRecommendation:
    return ModelRecommendation(
        title=title,
        catalogue_role_id=role,
        fit="strong",
        reasons=reasons or [reason(["nodejs"]), reason(["nodejs", "mysql"])],
        skills_to_build=["Docker", "Some Unknown Tool", "  "],
    )


class FakeProvider:
    name = "Fake"
    model = "fake-1"

    def __init__(self, advice: ModelAdvice | None = None, error: LlmError | None = None) -> None:
        self.advice, self.error, self.prompts = advice, error, []

    def generate_json(self, system: str, prompt: str, schema: type) -> ModelAdvice:
        self.prompts.append(prompt)
        if self.error:
            raise self.error
        assert self.advice is not None
        return self.advice


def run(*recs: ModelRecommendation, provider: FakeProvider | None = None):
    taxonomy, catalogue = load_data()
    fake = provider or FakeProvider(ModelAdvice(recommendations=list(recs)))
    return recommend_roles(request(), fake, taxonomy, catalogue)


def test_disabled_without_a_provider() -> None:
    taxonomy, catalogue = load_data()
    out = recommend_roles(request(), None, taxonomy, catalogue)
    assert out.status == "disabled" and out.recommendations == []


def test_a_grounded_recommendation_is_kept() -> None:
    out = run(rec())
    assert out.status == "ok" and out.dropped == 0 and len(out.recommendations) == 1
    kept = out.recommendations[0]
    assert kept.reasons[0].quote == "REST API with Node.js"
    # A name that is in the taxonomy gets its id, the others stay plain names; blanks vanish.
    names = {s.name: s.skill_id for s in kept.skills_to_build}
    assert names["Docker"] == "docker" and names["Some Unknown Tool"] is None and len(names) == 2
    assert out.provider == "Fake" and out.model == "fake-1"


def test_a_reason_citing_an_unknown_skill_drops_the_recommendation() -> None:
    out = run(rec(reasons=[reason(["nodejs"]), reason(["rust"])]))
    assert out.recommendations == [] and out.dropped == 1


def test_a_quote_that_is_not_in_the_evidence_drops_it() -> None:
    out = run(
        rec(reasons=[reason(["nodejs"]), reason(["nodejs"], quote="Led a team of 40 engineers")])
    )
    assert out.recommendations == [] and out.dropped == 1


def test_a_quote_must_come_from_a_cited_skill() -> None:
    # The sentence exists, but under nodejs: citing mysql alone for it is not grounded.
    out = run(rec(reasons=[reason(["nodejs"]), reason(["mysql"])]))
    assert out.recommendations == [] and out.dropped == 1


def test_a_very_short_quote_does_not_count() -> None:
    out = run(rec(reasons=[reason(["nodejs"], quote="API"), reason(["nodejs"])]))
    assert out.dropped == 1


def test_unknown_catalogue_role_is_dropped_and_outside_catalogue_is_allowed() -> None:
    out = run(rec(role="astronaut"), rec(role="outside_catalogue", title="Technical writer"))
    assert [r.title for r in out.recommendations] == ["Technical writer"]
    assert out.dropped == 1


def test_a_second_recommendation_for_the_same_catalogue_role_is_dropped() -> None:
    out = run(rec(), rec(title="Backend again"))
    assert len(out.recommendations) == 1 and out.dropped == 1


@pytest.mark.parametrize("count", [1, 4])
def test_wrong_number_of_reasons_is_dropped(count: int) -> None:
    out = run(rec(reasons=[reason(["nodejs"])] * count))
    assert out.recommendations == [] and out.dropped == 1


def test_at_most_five_are_returned() -> None:
    _, catalogue = load_data()
    recs = [rec(role=r.id, title=r.name) for r in catalogue.roles[:7]]
    out = run(*recs)
    assert len(out.recommendations) == 5 and out.dropped == 2


@pytest.mark.parametrize(
    ("kind", "status"),
    [("rate_limited", "rate_limited"), ("error", "unavailable"), ("no_key", "unavailable")],
)
def test_a_failing_model_returns_nothing_and_does_not_raise(kind: str, status: str, caplog) -> None:
    caplog.set_level(logging.DEBUG)
    out = run(provider=FakeProvider(error=LlmError(kind)))  # type: ignore[arg-type]
    assert out.status == status and out.recommendations == []
    assert SNIPPET not in caplog.text and "Node.js" not in caplog.text


def test_personal_strings_never_reach_the_model() -> None:
    assert scrub(EMAIL_SNIPPET) == "Reach me at or about the Node.js project."
    assert "github.com" not in scrub("Profile github.com/rahulverma and https://x.io/a")
    fake = FakeProvider(ModelAdvice(recommendations=[]))
    run(provider=fake)
    sent = fake.prompts[0]
    assert "example.com" not in sent and "98450" not in sent
    payload = json.loads(sent)
    assert {s["id"] for s in payload["analysis"]["skills"]} == {"nodejs", "mysql", "python"}
    assert any(r["id"] == "backend-developer" for r in payload["catalogue_roles"])


def test_prepare_caps_snippets_and_skills() -> None:
    long = "Wrote " + "very " * 100 + "long text about Node.js."
    skills = [
        AdviceSkill(id=f"s{i}", name=f"S{i}", strength=1.0, grade="applied", snippets=[long] * 5)
        for i in range(90)
    ]
    out = prepare(RecommendRolesRequest(skills=skills))
    assert len(out.skills) == 60 and all(len(s.snippets) == 2 for s in out.skills)
    assert all(len(sn) <= 240 for s in out.skills for sn in s.snippets)


def test_no_skills_means_no_model_call() -> None:
    fake = FakeProvider(ModelAdvice(recommendations=[]))
    taxonomy, catalogue = load_data()
    out = recommend_roles(RecommendRolesRequest(skills=[]), fake, taxonomy, catalogue)
    assert out.status == "ok" and fake.prompts == []


# --------------------------------------------------------------------------- the HTTP endpoint


def test_endpoint_uses_the_active_provider_and_health_reports_it() -> None:
    fake = FakeProvider(ModelAdvice(recommendations=[rec()]))
    with TestClient(app) as client:
        set_active_provider(fake)
        try:
            assert client.get("/health").json()["llm_enabled"] is True
            body = client.post("/recommend-roles", json=request().model_dump(mode="json")).json()
        finally:
            set_active_provider(None)
        assert client.get("/health").json()["llm_enabled"] is False
    assert (
        body["status"] == "ok"
        and body["recommendations"][0]["catalogue_role_id"] == "backend-developer"
    )


def test_endpoint_answers_disabled_when_off() -> None:
    with TestClient(app) as client:
        body = client.post("/recommend-roles", json=request().model_dump(mode="json")).json()
    assert body == {
        "status": "disabled",
        "recommendations": [],
        "dropped": 0,
        "provider": None,
        "model": None,
    }


# --------------------------------------------------------------------------- the Gemini adapter


class _Models:
    def __init__(self, response=None, error: Exception | None = None) -> None:
        self.response, self.error, self.kwargs = response, error, {}

    def generate_content(self, **kwargs):
        self.kwargs = kwargs
        if self.error:
            raise self.error
        return self.response


def gemini(models: _Models) -> GeminiProvider:
    provider = GeminiProvider.__new__(GeminiProvider)
    provider.model = "gemini-test"
    provider._types = SimpleNamespace(GenerateContentConfig=lambda **kw: SimpleNamespace(**kw))
    provider._client = SimpleNamespace(models=models)
    return provider


def test_gemini_asks_for_structured_json_and_parses_it() -> None:
    advice = ModelAdvice(recommendations=[rec()])
    models = _Models(SimpleNamespace(parsed=advice, text=None))
    out = gemini(models).generate_json("sys", "prompt", ModelAdvice)
    assert out == advice
    config = models.kwargs["config"]
    assert config.response_mime_type == "application/json" and config.response_schema is ModelAdvice
    assert models.kwargs["model"] == "gemini-test" and config.system_instruction == "sys"


def test_gemini_falls_back_to_the_text_when_not_parsed() -> None:
    text = ModelAdvice(recommendations=[]).model_dump_json()
    out = gemini(_Models(SimpleNamespace(parsed=None, text=text))).generate_json(
        "s", "p", ModelAdvice
    )
    assert out.recommendations == []


def test_gemini_failures_become_a_kind_without_the_message() -> None:
    class Quota(Exception):
        code = 429

    with pytest.raises(LlmError) as quota:
        gemini(_Models(error=Quota("secret resume text in message"))).generate_json(
            "s", "p", ModelAdvice
        )
    assert quota.value.kind == "rate_limited" and "secret" not in str(quota.value)
    with pytest.raises(LlmError) as other:
        gemini(_Models(error=RuntimeError("boom"))).generate_json("s", "p", ModelAdvice)
    assert other.value.kind == "error"
    with pytest.raises(LlmError) as bad:
        gemini(_Models(SimpleNamespace(parsed=None, text="not json"))).generate_json(
            "s", "p", ModelAdvice
        )
    assert bad.value.kind == "error"
