import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.pipeline.jd import match_job_description
from app.schemas import SkillStrength

JD = """Backend Developer

About us
We build payment software in Hyderabad. Our Kubernetes cluster is the envy of the town.

Requirements
- Strong Python and SQL skills.
- Hands-on experience with Docker.
- Must know Git.

Nice to have
- Exposure to AWS.
- Redis is a plus.

Benefits
- Free lunch and a gym with React classes.
"""


def have(**strengths: float) -> list[SkillStrength]:
    return [SkillStrength(skill_id=k, strength=v) for k, v in strengths.items()]


def by_id(result):
    return {r.skill_id: r for r in result.requirements}


def test_levels_come_from_headings_and_wording() -> None:
    r = by_id(match_job_description(JD, []))
    assert {r[k].level for k in ("python", "sql", "docker", "git")} == {"must"}
    assert {r[k].level for k in ("aws", "redis")} == {"nice"}


def test_company_and_benefit_sections_are_skipped() -> None:
    r = by_id(match_job_description(JD, []))
    assert "kubernetes" not in r
    assert "react" not in r


def test_every_requirement_has_its_sentence_and_offsets() -> None:
    result = match_job_description(JD, [])
    assert result.requirements
    for req in result.requirements:
        assert JD[req.start : req.end] == req.matched_text
        assert req.matched_text.lower() in req.sentence.lower()
        assert JD[req.sentence_start :].startswith(req.sentence.split()[0])


def test_statuses_follow_strength() -> None:
    r = by_id(match_job_description(JD, have(python=1.0, sql=0.5)))
    assert r["python"].status == "matched"
    assert r["sql"].status == "partial"
    assert r["docker"].status == "missing"


def test_score_weights_must_twice_nice() -> None:
    result = match_job_description(JD, have(python=1.0, aws=1.0))
    # must: python sql docker git = 8 max, nice: aws redis = 2 max
    assert result.maximum == 10
    assert result.earned == 3  # python 2 + aws 1
    assert result.match_percent == 30.0


def test_everything_applied_is_one_hundred() -> None:
    ids = {r.skill_id for r in match_job_description(JD, []).requirements}
    result = match_job_description(JD, [SkillStrength(skill_id=i, strength=1.0) for i in ids])
    assert result.match_percent == 100.0


def test_extra_skills_are_resume_skills_the_jd_does_not_ask_for() -> None:
    result = match_job_description(JD, have(python=1.0, java=1.0, react=0.5))
    assert {e.skill_id for e in result.extra} == {"java", "react"}


def test_a_must_have_beats_a_nice_to_have_mention() -> None:
    text = (
        "Requirements\n- Python development.\n\n"
        "Nice to have\n- Python machine learning libraries and more.\n"
        + "x" * 200
    )
    r = by_id(match_job_description(text, []))
    assert r["python"].level == "must"


def test_text_with_no_known_skill_scores_zero() -> None:
    result = match_job_description("We value punctuality and kindness. " * 10, have(python=1.0))
    assert result.requirements == []
    assert result.match_percent == 0.0


def test_fuzzy_misspellings_in_the_jd_are_not_requirements() -> None:
    r = by_id(
        match_job_description(
            "Requirements\n- Experience with Kubernets and Dockr.\n" + "x" * 200, []
        )
    )
    assert r == {}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_endpoint_returns_a_match(client: TestClient) -> None:
    res = client.post(
        "/jd-match", json={"jd_text": JD, "skills": [{"skill_id": "python", "strength": 1.0}]}
    )
    assert res.status_code == 200
    assert res.json()["requirements"]


def test_endpoint_rejects_short_and_long_text(client: TestClient) -> None:
    assert client.post("/jd-match", json={"jd_text": "short", "skills": []}).status_code == 422
    assert client.post("/jd-match", json={"jd_text": "x" * 8001, "skills": []}).status_code == 422
