"""Non-technical skills and roles (taxonomy 1.3) and the ranked best-fit list."""

from fastapi.testclient import TestClient

from app.data import load_category_roles, load_data
from app.main import app
from app.pipeline.analyze import read_resume
from app.pipeline.compare import BEST_FIT_COUNT, best_fit, with_category_match
from app.schemas import CategoryScore, PredictedCategory

taxonomy, catalogue = load_data()

HR_RESUME = """Anita Rao
anita.rao@example.com | +91 98765 43210

Summary
Management graduate keen on people operations.

Education
MBA in Human Resources, Pune Institute, CGPA 8.1, 2025

Skills
Recruitment, Onboarding, HRIS, Payroll, Employee engagement, Microsoft Excel

Experience
HR intern, Sunrise Technologies
- Ran recruitment for 12 openings, screening candidates and coordinating interviews.
- Handled onboarding for 30 new joiners and kept employee records in the HRIS.
- Prepared monthly payroll inputs and supported performance management reviews.
- Organised employee engagement events and reported on HR analytics.
"""

ENGINEER_RESUME = """Ravi Kumar
ravi@example.com

Education
B.Tech Computer Science, 2025, CGPA 8.0

Skills
Python, Java, SQL, Git, Docker

Projects
Task API
- Built REST APIs in Python with FastAPI and PostgreSQL, deployed with Docker.
- Wrote unit tests and used Git for version control.
"""


def found(text: str) -> dict[str, float]:
    skills = read_resume(text, taxonomy).skills
    return {
        s.id: (1.0 if s.strength == "applied" else 0.5) for s in skills if s.counts_toward_score
    }


def test_the_catalogue_has_eight_non_technical_roles() -> None:
    groups = [r.group for r in catalogue.roles]
    assert groups.count("non_technical") == 8
    assert groups.count("technical") == 14


def test_non_technical_skills_are_found_in_text() -> None:
    text = (
        "Managed talent acquisition and candidate sourcing. Ran payroll and employee relations. "
        "Handled GST filing and bank reconciliation in Tally. Planned Google Ads campaigns and "
        "wrote SEO blog posts. Did lead generation and account management for key clients."
    )
    ids = set(found(text))
    assert {
        "talent-acquisition",
        "candidate-sourcing",
        "payroll",
        "employee-relations",
        "gst",
        "reconciliation",
        "google-ads",
        "lead-generation",
        "account-management",
    } <= ids


def test_an_hr_resume_ranks_people_operations_first() -> None:
    ranked = best_fit(found(HR_RESUME), frozenset(), catalogue, taxonomy)
    assert ranked[0].role_id == "people-operations-hr-associate"
    assert ranked[0].group == "non_technical"
    assert len(ranked) == BEST_FIT_COUNT
    assert [r.score for r in ranked] == sorted((r.score for r in ranked), reverse=True)
    assert ranked[0].matched_core
    assert all(r.score > 0 for r in ranked)


def test_an_engineering_resume_ranks_a_technical_role_first() -> None:
    ranked = best_fit(found(ENGINEER_RESUME), frozenset(), catalogue, taxonomy)
    assert ranked[0].group == "technical"


def test_a_resume_with_no_skills_has_no_best_fit() -> None:
    assert best_fit({}, frozenset(), catalogue, taxonomy) == []


def test_best_fit_names_the_main_missing_core_skill() -> None:
    ranked = best_fit(found(HR_RESUME), frozenset(), catalogue, taxonomy)
    top = ranked[0]
    assert top.core_total >= len(top.matched_core)
    if top.main_missing is not None:
        assert top.main_missing.skill_id not in {s.skill_id for s in top.matched_core}


def test_every_mapped_role_exists() -> None:
    role_ids = {r.id for r in catalogue.roles}
    for label, ids in load_category_roles().items():
        assert ids, label
        assert set(ids) <= role_ids, label


def test_the_classifier_category_is_noted_beside_the_role_and_changes_no_score() -> None:
    ranked = best_fit(found(HR_RESUME), frozenset(), catalogue, taxonomy)
    predicted = PredictedCategory(
        categories=[CategoryScore(label="Human Resources", probability=0.9)],
        top_words=[],
        note="x",
        model="m",
    )
    noted = with_category_match(ranked, predicted, load_category_roles())
    assert noted[0].category_match == "Human Resources"
    assert [r.score for r in noted] == [r.score for r in ranked]
    assert with_category_match(ranked, None, load_category_roles()) == ranked


def test_analyze_returns_best_fit_beside_the_chosen_roles() -> None:
    client = TestClient(app)
    body = client.post(
        "/analyze", json={"text": HR_RESUME, "target_roles": ["backend-developer"]}
    ).json()
    assert [r["role_id"] for r in body["roles"]] == ["backend-developer"]
    assert body["best_fit"][0]["role_id"] == "people-operations-hr-associate"
    assert body["engine_version"] == "1.4.0"
