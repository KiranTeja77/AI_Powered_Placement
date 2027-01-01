"""The career advisor: the model is faked, because what matters is how its answer is checked."""

import json
import logging
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.data import load_data
from app.llm.advisor import prepare, readiness_by_role, recommend_roles, scrub
from app.llm.provider import GeminiProvider, LlmError
from app.llm.state import set_active_provider
from app.main import app
from app.schemas import (
    AdviceRole,
    AdviceSkill,
    AdviceSnippet,
    ModelAdvice,
    ModelReason,
    ModelRecommendation,
    RecommendRolesRequest,
)

SNIPPET = "Built a REST API with Node.js and MySQL used by 300 students."
EMAIL_SNIPPET = "Reach me at rahul.verma@example.com or +91 98450 12345 about the Node.js project."


def snip(text: str, section: str = "projects") -> AdviceSnippet:
    return AdviceSnippet(text=text, section=section)  # type: ignore[arg-type]


def skill(sid: str, grade: str = "applied", *snippets: AdviceSnippet) -> AdviceSkill:
    return AdviceSkill(
        id=sid,
        name=sid.title(),
        strength=1.0 if grade == "applied" else 0.5,
        grade=grade,  # type: ignore[arg-type]
        snippets=list(snippets),
    )


def request(backend: float = 72.0, analyst: float = 22.0) -> RecommendRolesRequest:
    return RecommendRolesRequest(
        skills=[
            skill("nodejs", "applied", snip(SNIPPET)),
            skill("mysql", "listed", snip("Databases: MySQL, PostgreSQL", "skills")),
            skill("python", "applied", snip(EMAIL_SNIPPET)),
            skill("docker", "applied", snip("Packaged the service with Docker.", "experience")),
            skill("git", "applied", snip("Used Git for every project in the team.")),
            # Named only in the summary: what the student hopes for, not what they have done.
            skill(
                "confluence", "listed", snip("Eager to learn Workday and Confluence.", "summary")
            ),
        ],
        sections=["skills", "projects"],
        best_fit=[
            AdviceRole(role_id="backend-developer", name="Backend Developer", score=backend),
            AdviceRole(role_id="data-analyst", name="Data Analyst", score=analyst),
        ],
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


def run(
    *recs: ModelRecommendation,
    provider: FakeProvider | None = None,
    req: RecommendRolesRequest | None = None,
):
    taxonomy, catalogue = load_data()
    fake = provider or FakeProvider(ModelAdvice(recommendations=list(recs)))
    return recommend_roles(req or request(), fake, taxonomy, catalogue)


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
    assert {s["id"] for s in payload["analysis"]["skills"]} == {
        "nodejs",
        "mysql",
        "python",
        "docker",
        "git",
        "confluence",
    }
    assert any(r["id"] == "backend-developer" for r in payload["catalogue_roles"])


def test_prepare_caps_snippets_and_skills() -> None:
    long = "Wrote " + "very " * 100 + "long text about Node.js."
    skills = [
        AdviceSkill(
            id=f"s{i}", name=f"S{i}", strength=1.0, grade="applied", snippets=[snip(long)] * 5
        )
        for i in range(90)
    ]
    out = prepare(RecommendRolesRequest(skills=skills))
    assert len(out.skills) == 60 and all(len(s.snippets) == 2 for s in out.skills)
    assert all(len(sn.text) <= 240 for s in out.skills for sn in s.snippets)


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
        "downgraded": 0,
        "drop_reasons": {},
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


# ------------------------------------------------------------ fit agrees with readiness


def fit_rec(
    role: str, fit: str, ids: list[str] | None = None, title: str = "Role"
) -> ModelRecommendation:
    return ModelRecommendation(
        title=title,
        catalogue_role_id=role,
        fit=fit,  # type: ignore[arg-type]
        reasons=[
            reason(ids or ["nodejs"]),
            reason(ids or ["nodejs"], quote="Databases: MySQL")
            if False
            else reason(ids or ["nodejs"]),
        ],
        skills_to_build=[],
    )


@pytest.mark.parametrize(
    ("readiness", "asked", "shown"),
    [
        (72.0, "strong", "strong"),
        (60.0, "strong", "strong"),
        (59.9, "strong", "possible"),
        (35.0, "possible", "possible"),
        (34.9, "possible", "stretch"),
        (22.1, "strong", "stretch"),
        (40.0, "strong", "possible"),
        (80.0, "stretch", "stretch"),  # a lower level than allowed is the model's call
        (80.0, "possible", "possible"),
    ],
)
def test_fit_never_exceeds_what_readiness_allows(readiness: float, asked: str, shown: str) -> None:
    out = run(fit_rec("backend-developer", asked), req=request(backend=readiness))
    rec_out = out.recommendations[0]
    assert rec_out.fit == shown
    if asked == shown:
        assert rec_out.downgraded_from is None and out.downgraded == 0
    else:
        assert rec_out.downgraded_from == asked and out.downgraded == 1


def test_a_downgrade_does_not_drop_the_recommendation() -> None:
    out = run(fit_rec("backend-developer", "strong"), req=request(backend=22.1))
    assert out.dropped == 0 and len(out.recommendations) == 1


def test_outside_catalogue_is_capped_at_possible_without_three_applied_skills() -> None:
    out = run(fit_rec("outside_catalogue", "strong", ["nodejs", "python"]))
    assert out.recommendations[0].fit == "possible"
    assert out.recommendations[0].downgraded_from == "strong"


def test_outside_catalogue_may_be_strong_with_three_applied_skills() -> None:
    out = run(fit_rec("outside_catalogue", "strong", ["nodejs", "python", "docker"]))
    assert out.recommendations[0].fit == "strong" and out.downgraded == 0


def test_outside_catalogue_listed_skills_do_not_count_as_applied() -> None:
    # nodejs and python are applied, mysql is only listed: two applied, so still capped.
    ids = ["nodejs", "python", "mysql"]
    out = run(
        ModelRecommendation(
            title="Writer",
            catalogue_role_id="outside_catalogue",
            fit="strong",
            reasons=[
                reason(["nodejs", "python"]),
                reason(["mysql"], quote="Databases: MySQL"),
            ],
            skills_to_build=[],
        )
    )
    assert ids and out.recommendations[0].fit == "possible"


def test_a_catalogue_role_the_caller_did_not_score_gets_its_readiness_computed() -> None:
    # devops-engineer is not in the request's role list, and the student shows almost none of its
    # skills. Its readiness is computed from the skills, so "strong" cannot stand, even with skills
    # cited as applied: the catalogue-role rule (readiness), not the outside-catalogue rule.
    req = request(backend=80.0)
    taxonomy, catalogue = load_data()
    scores = readiness_by_role(req, taxonomy, catalogue)
    assert "devops-engineer" in scores and scores["devops-engineer"] < 35.0
    out = run(fit_rec("devops-engineer", "strong", ["nodejs", "python", "docker"]), req=req)
    assert out.recommendations[0].fit == "stretch"
    assert out.recommendations[0].downgraded_from == "strong"


def test_scores_the_caller_sent_win_over_the_computed_ones() -> None:
    req = request(backend=77.7)
    taxonomy, catalogue = load_data()
    assert readiness_by_role(req, taxonomy, catalogue)["backend-developer"] == 77.7


# ------------------------------------------------------------------ evidence quality


def test_the_summary_is_never_shown_to_the_model() -> None:
    fake = FakeProvider(ModelAdvice(recommendations=[]))
    run(provider=fake)
    sent = json.loads(fake.prompts[0])
    skills = {s["id"]: s for s in sent["analysis"]["skills"]}
    assert skills["confluence"]["snippets"] == []
    assert "Eager to learn" not in fake.prompts[0]
    assert skills["nodejs"]["snippets"][0]["section"] == "projects"


@pytest.mark.parametrize("section", ["summary", "header", "achievements", "interests", "other"])
def test_prepare_drops_sentences_from_sections_that_show_no_work(section: str) -> None:
    req = RecommendRolesRequest(skills=[skill("python", "applied", snip(SNIPPET, section))])
    assert prepare(req).skills[0].snippets == []


@pytest.mark.parametrize(
    "section", ["projects", "experience", "skills", "education", "certifications"]
)
def test_prepare_keeps_sentences_from_sections_that_show_work(section: str) -> None:
    req = RecommendRolesRequest(skills=[skill("python", "applied", snip(SNIPPET, section))])
    assert len(prepare(req).skills[0].snippets) == 1


def test_citing_a_skill_that_has_only_summary_evidence_drops_the_recommendation() -> None:
    out = run(
        ModelRecommendation(
            title="Tools",
            catalogue_role_id="data-analyst",
            fit="possible",
            reasons=[
                ModelReason(text="Knows Confluence.", skill_ids=["confluence"], quote=""),
                reason(["nodejs"]),
            ],
            skills_to_build=[],
        )
    )
    assert out.recommendations == [] and out.dropped == 1
    assert out.drop_reasons == {"weak_evidence": 1}


def test_a_recommendation_with_no_applied_skill_and_no_figure_is_dropped() -> None:
    out = run(
        ModelRecommendation(
            title="Databases",
            catalogue_role_id="data-analyst",
            fit="possible",
            reasons=[
                ModelReason(text="Lists MySQL.", skill_ids=["mysql"], quote=""),
                ModelReason(text="Lists PostgreSQL.", skill_ids=["mysql"], quote="PostgreSQL"),
            ],
            skills_to_build=[],
        )
    )
    assert out.recommendations == [] and out.drop_reasons == {"no_applied_evidence": 1}


def test_listed_skills_are_enough_when_a_quotation_states_a_figure() -> None:
    req = RecommendRolesRequest(
        skills=[
            skill(
                "mysql", "listed", snip("Managed a MySQL database of 12,000 records", "experience")
            )
        ],
        best_fit=[AdviceRole(role_id="data-analyst", name="Data Analyst", score=50.0)],
    )
    out = run(
        ModelRecommendation(
            title="Data",
            catalogue_role_id="data-analyst",
            fit="possible",
            reasons=[
                ModelReason(text="Ran a database.", skill_ids=["mysql"], quote="12,000 records"),
                ModelReason(text="Uses MySQL.", skill_ids=["mysql"], quote="Managed a MySQL"),
            ],
            skills_to_build=[],
        ),
        req=req,
    )
    assert len(out.recommendations) == 1 and out.dropped == 0


def test_drops_are_counted_by_rule() -> None:
    out = run(
        fit_rec("backend-developer", "strong"),
        fit_rec("astronaut", "strong"),
        fit_rec("backend-developer", "strong", title="Again"),
        fit_rec("data-analyst", "strong", ["rust"]),
    )
    assert out.dropped == 3 and out.downgraded == 0
    assert out.drop_reasons == {"unknown_role": 1, "duplicate_role": 1, "unknown_skill": 1}


def test_an_internship_section_counts_as_evidence_of_work() -> None:
    """An "Internships" heading is read as the experience section, which the advisor may cite."""
    from app.data import load_data as _load
    from app.pipeline.analyze import read_resume

    taxonomy, _ = _load()
    text = (
        "Internships\nSummer intern at Acme\n"
        "- Built REST APIs with Python and Docker in a team of four.\n"
    )
    sections = {s.name for s in read_resume(text * 3, taxonomy).sections}
    assert "experience" in sections


def test_a_request_may_carry_every_role_of_the_catalogue() -> None:
    """With no target roles an analysis scores all 22 roles, and the API sends them all."""
    _, catalogue = load_data()
    req = request().model_copy(
        update={
            "best_fit": [AdviceRole(role_id=r.id, name=r.name, score=10.0) for r in catalogue.roles]
        }
    )
    assert len(req.best_fit) == len(catalogue.roles) > 20
    RecommendRolesRequest.model_validate(req.model_dump())
