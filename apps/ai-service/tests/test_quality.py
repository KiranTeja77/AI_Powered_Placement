from pathlib import Path

from app.data import load_data
from app.pipeline.analyze import read_resume
from app.pipeline.quality import assess_quality
from app.schemas import Quality, QualityCheck

taxonomy, _ = load_data()
FIXTURES = Path(__file__).parent / "fixtures" / "resumes"

GOOD = (
    """Asha Rao
asha@example.com | +91 98765 43210 | github.com/asharao | linkedin.com/in/asharao

SUMMARY
Final-year CSE student who builds web backends.

EDUCATION
B.Tech CSE, Example Institute, 2027
CGPA: 8.4/10

SKILLS
Python, SQL, Git, Docker

PROJECTS
Library App | Python, SQL
- Built a catalogue used by 300 students with Python and SQL.
- Reduced search time by 40% by adding a SQL index.
- Containerised 3 services with Docker and automated builds using Git hooks.

EXPERIENCE
Backend Intern, Brightwave (Jun 2025 - Aug 2025)
- Designed 6 REST endpoints in Python for the billing team.
- Fixed 25 bugs and improved test coverage to 80% with pytest.

CERTIFICATIONS
AWS Cloud Practitioner
"""
    + "Extra words to reach a sensible length. " * 20
)


def quality(text: str) -> Quality:
    reading = read_resume(text, taxonomy)
    return assess_quality(reading.text, reading.sections, reading.fields, reading.skills)


def check(q: Quality, check_id: str) -> QualityCheck:
    return next(c for c in q.checks if c.id == check_id)


def group_score(q: Quality, group: str) -> float:
    return next(s.score for s in q.scores if s.group == group)


# ------------------------------------------------------------------ overall


def test_a_well_written_resume_scores_high_in_every_group() -> None:
    q = quality(GOOD)
    assert q.score >= 80
    assert [s.group for s in q.scores] == ["structure", "impact", "evidence", "contact"]
    assert round(sum(s.weight for s in q.scores), 6) == 1
    assert all(group_score(q, g) >= 60 for g in ("structure", "impact", "evidence", "contact"))


def test_the_overall_score_is_the_weighted_sum_of_the_groups() -> None:
    q = quality(GOOD)
    assert q.score == round(sum(s.score * s.weight for s in q.scores), 1)
    assert 0 <= q.score <= 100


def test_every_check_range_points_at_real_text() -> None:
    for name in ("01_cse_fullstack.txt", "05_ece_embedded.txt", "15_edge_cases.txt"):
        text = (FIXTURES / name).read_text(encoding="utf-8")
        reading = read_resume(text, taxonomy)
        q = assess_quality(reading.text, reading.sections, reading.fields, reading.skills)
        for c in q.checks:
            assert (c.start is None) == (c.end is None)
            if c.start is not None and c.end is not None:
                assert 0 <= c.start < c.end <= len(reading.text), c.id
        assert all(c.message.strip() for c in q.checks)


# ------------------------------------------------------------------ structure


def test_missing_sections_fail_with_a_severity() -> None:
    q = quality("Asha Rao\nasha@example.com\n\nSKILLS\nPython, SQL\n" + "filler words here " * 60)
    assert check(q, "structure:education").passed is False
    assert check(q, "structure:education").severity == "high"
    assert check(q, "structure:work").passed is False
    assert check(q, "structure:skills").passed is True
    assert check(q, "structure:summary").severity == "low"
    assert group_score(q, "structure") < 50


def test_length_is_checked_in_words() -> None:
    short = quality("EDUCATION\nB.Tech\nSKILLS\nPython\n" + "x " * 10)
    assert check(short, "structure:length").passed is False
    assert check(short, "structure:length").severity == "medium"
    assert check(quality(GOOD), "structure:length").passed is True
    assert check(quality(GOOD + "word " * 1200), "structure:length").passed is False


# ------------------------------------------------------------------ impact


def test_bullets_without_a_verb_get_a_finding_at_their_position() -> None:
    text = GOOD.replace("- Built a catalogue", "- Responsible for a catalogue")
    q = quality(text)
    finding = next(
        c for c in q.checks if c.id.startswith("impact:bullet:") and "action verb" in c.message
    )
    assert finding.passed is False and finding.severity == "medium"
    assert text[finding.start : finding.end].startswith("Responsible for a catalogue")


def test_a_bullet_with_a_verb_but_no_number_is_told_to_add_one() -> None:
    q = quality(
        GOOD.replace(
            "- Reduced search time by 40% by adding a SQL index.",
            "- Improved the search with a SQL index.",
        )
    )
    assert any("Add a number" in c.message for c in q.checks if c.id.startswith("impact:bullet:"))


def test_a_year_alone_is_not_an_impact_number() -> None:
    q = quality(
        GOOD.replace(
            "- Reduced search time by 40% by adding a SQL index.",
            "- Improved search in 2025 with a SQL index.",
        )
    )
    assert any("Add a number" in c.message for c in q.checks if c.id.startswith("impact:bullet:"))


def test_a_bullet_without_a_tool_gets_a_low_severity_note() -> None:
    q = quality(
        GOOD.replace(
            "- Built a catalogue used by 300 students with Python and SQL.",
            "- Built a catalogue used by 300 students for the library.",
        )
    )
    notes = [c for c in q.checks if c.id.startswith("impact:bullet:") and "tool" in c.message]
    assert notes and notes[0].severity == "low"


def test_aggregate_ratios_are_reported() -> None:
    q = quality(GOOD)
    for key in ("verbs", "numbers", "tools"):
        assert check(q, f"impact:{key}").passed is True
    weak = quality(
        GOOD.replace("- Built", "- Was part of")
        .replace("- Reduced", "- Helped")
        .replace("- Designed", "- Responsible for")
    )
    assert check(weak, "impact:verbs").passed is False
    assert group_score(weak, "impact") < group_score(q, "impact")


def test_no_bullets_is_a_single_high_severity_finding() -> None:
    q = quality("EDUCATION\nB.Tech\n\nSKILLS\nPython, SQL\n" + "word " * 200)
    assert group_score(q, "impact") == 0
    only = [c for c in q.checks if c.group == "impact"]
    assert [c.id for c in only] == ["impact:no-bullets"] and only[0].severity == "high"


def test_the_number_of_bullet_findings_is_capped() -> None:
    bullets = "\n".join(f"- Did thing number {i} for the team here" for i in range(20))
    q = quality(f"PROJECTS\nApp | Python\n{bullets}\n" + "filler " * 150)
    assert len([c for c in q.checks if c.id.startswith("impact:bullet:")]) == 8


# ------------------------------------------------------------------ skills evidence


def test_the_evidence_score_is_the_share_of_applied_skills() -> None:
    q = quality(GOOD)
    reading = read_resume(GOOD, taxonomy)
    counted = [s for s in reading.skills if s.counts_toward_score]
    applied = [s for s in counted if s.grade == "applied"]
    assert group_score(q, "evidence") == round(100 * len(applied) / len(counted), 1)


def test_listed_only_skills_point_at_where_they_are_listed() -> None:
    text = GOOD.replace(
        "SKILLS\nPython, SQL, Git, Docker", "SKILLS\nPython, SQL, Git, Docker, Kubernetes"
    )
    q = quality(text)
    note = next(c for c in q.checks if c.id == "evidence:listed:kubernetes")
    assert note.severity == "low" and "only listed" in note.message
    assert text[note.start : note.end] == "Kubernetes"


def test_no_skills_at_all_is_a_high_severity_failure() -> None:
    q = quality(
        "PROJECTS\n- Built a thing for friends with great care and long hours\n" + "word " * 200
    )
    assert group_score(q, "evidence") == 0
    assert check(q, "evidence:none").severity == "high"


# ------------------------------------------------------------------ contact


def test_contact_checks_report_what_is_found_and_where() -> None:
    q = quality(GOOD)
    for key in ("email", "phone", "linkedin", "github"):
        c = check(q, f"contact:{key}")
        assert c.passed and c.start is not None
    assert group_score(q, "contact") == 100


def test_missing_contact_details_fail_with_their_own_severity() -> None:
    q = quality("Asha Rao\n\nEDUCATION\nB.Tech\n" + "word " * 200)
    assert group_score(q, "contact") == 0
    assert check(q, "contact:email").severity == "high"
    assert check(q, "contact:phone").severity == "high"
    assert check(q, "contact:linkedin").severity == "medium"
    assert check(q, "contact:github").passed is False
    assert check(q, "contact:github").start is None


def test_only_an_email_scores_its_weight() -> None:
    q = quality("Asha Rao\nasha@example.com\n\nEDUCATION\nB.Tech\n" + "word " * 200)
    assert group_score(q, "contact") == 30
