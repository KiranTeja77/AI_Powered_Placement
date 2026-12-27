"""The semantic layer's logic, tested with a deterministic stand-in for the embedding model.

The stand-in turns each text into a bag of hashed words, so two texts are similar when they share
words. That is enough to test everything this code does (finding sentences, skipping skills the
rules found, thresholds, offsets, switching off) without downloading a model. One test at the end
uses the real model and is skipped when the model folder is not there.
"""

import logging
import re
import zlib
from collections.abc import Sequence

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app.config import SEMANTIC_MODEL_DIR
from app.data import load_data
from app.main import app
from app.pipeline.analyze import analyze, read_resume
from app.pipeline.jd import match_job_description
from app.pipeline.normalize import normalize
from app.pipeline.semantic import (
    SemanticIndex,
    add_jd_semantics,
    build_index,
    candidates,
    load_encoder,
    role_fit,
    select,
    skill_text,
    split_units,
)
from app.schemas import SkillStrength

TAXONOMY, CATALOGUE = load_data()
DIMS = 256

RESUME = """Asha Rao
asha.rao@example.com | +91 98765 43210

SUMMARY
Student who enjoys writing articles for the college magazine.

SKILLS
Python, SQL

PROJECTS
College Magazine Site
- Writing articles, blogs, captions and product descriptions for the college magazine every month
- Built a small tool in Python to count words in each article
- Fixed it.

EXPERIENCE
Intern, Example Media
Edited blogs and captions for social posts, mostly short product descriptions for clients.
"""


def fake_encode(texts: Sequence[str]) -> np.ndarray:
    out = np.zeros((len(texts), DIMS), dtype=np.float32)
    for row, text in enumerate(texts):
        for word in re.findall(r"[a-z]+", text.lower()):
            out[row, zlib.crc32(word.encode()) % DIMS] += 1.0
        norm = np.linalg.norm(out[row])
        if norm:
            out[row] /= norm
    return out


@pytest.fixture(scope="module")
def index() -> SemanticIndex:
    return build_index(fake_encode, TAXONOMY, CATALOGUE, threshold=0.3)


def reading(text: str = RESUME):
    return read_resume(text, TAXONOMY)


# --------------------------------------------------------------------------- the data


def test_every_skill_has_a_one_line_description() -> None:
    assert len(TAXONOMY.skills) == 495
    for skill in TAXONOMY.skills:
        assert skill.description, skill.id
        assert "\n" not in skill.description, skill.id
        assert 20 <= len(skill.description) <= 160, skill.id


def test_skill_text_has_name_description_and_aliases() -> None:
    text = skill_text("Python", "Writing programs", ["python3", "py"])
    assert text == "Python. Writing programs Also called: python3, py."
    assert skill_text("Git", "Tracking changes", []) == "Git. Tracking changes"


# --------------------------------------------------------------------------- sentences


def test_units_point_at_their_own_text_and_skip_headings_and_short_lines() -> None:
    r = reading()
    units = split_units(r.text, r.sections, ("projects", "experience", "summary"), 4)
    assert units
    for unit in units:
        assert r.text[unit.start : unit.end] == unit.sentence
        assert unit.section in {"projects", "experience", "summary"}
    sentences = [u.sentence for u in units]
    assert not any(s.startswith("- ") for s in sentences)  # the bullet mark is not part of it
    assert "Fixed it." not in sentences  # too short
    assert "PROJECTS" not in sentences and "SUMMARY" not in sentences  # headings


def test_the_skills_section_and_header_are_not_read_for_suggestions() -> None:
    r = reading()
    units = split_units(r.text, r.sections, ("projects", "experience", "summary"), 1)
    assert all(u.section != "skills" for u in units)
    assert all("asha.rao@example.com" not in u.sentence for u in units)


# --------------------------------------------------------------------------- suggestions


def test_a_skill_the_rules_missed_is_suggested_with_its_sentence(index: SemanticIndex) -> None:
    r = reading()
    known = {s.id for s in r.skills}
    # The stand-in encoder hashes words, and the aliases taxonomy 1.3 added to this skill thin out
    # its vector, so the bar is 0.4 here. The test is about the sentence evidence, not the ranking.
    found = select(candidates(index, r.text, r.sections, known), 0.4, per_sentence=6)
    by_id = {s.skill_id: s for s in found}
    assert "content-writing" in by_id
    suggestion = by_id["content-writing"]
    assert r.text[suggestion.start : suggestion.end] == suggestion.sentence
    assert suggestion.section == "projects" and suggestion.grade == "applied"
    assert 0.4 <= suggestion.similarity <= 1.0
    assert suggestion.source == "semantic"


def test_skills_the_rules_already_found_are_never_suggested(index: SemanticIndex) -> None:
    r = reading()
    known = {s.id for s in r.skills}
    assert "python" in known
    ids = {c.skill_id for c in candidates(index, r.text, r.sections, known, floor=0.0)}
    assert not ids & known


def test_threshold_and_per_sentence_cap(index: SemanticIndex) -> None:
    r = reading()
    found = candidates(index, r.text, r.sections, {s.id for s in r.skills}, floor=0.1)
    assert len(select(found, 0.9)) <= len(select(found, 0.3))
    capped = select(found, 0.1, per_sentence=1)
    assert len({s.start for s in capped}) == len(capped)  # one suggestion per sentence
    assert [s.similarity for s in capped] == sorted((s.similarity for s in capped), reverse=True)
    assert len(select(found, 0.1, per_sentence=5, limit=2)) == 2


def test_a_summary_sentence_is_graded_listed(index: SemanticIndex) -> None:
    r = reading()
    found = candidates(index, r.text, r.sections, set(), floor=0.0)
    assert {s.grade for s in found if s.section == "summary"} <= {"listed"}


# --------------------------------------------------------------------------- the switch


def test_off_by_default_nothing_changes() -> None:
    plain = analyze(RESUME, [])
    assert plain.semantic_suggestions == []
    assert all(role.semantic_fit is None for role in plain.roles)


def test_suggestions_never_change_the_rule_result(index: SemanticIndex) -> None:
    plain = analyze(RESUME, ["backend-developer"])
    hybrid = analyze(RESUME, ["backend-developer"], semantic=index)
    assert hybrid.semantic_suggestions
    assert hybrid.skills == plain.skills
    assert hybrid.suggestions == plain.suggestions
    assert hybrid.quality == plain.quality
    assert [(r.role_id, r.score, r.items) for r in hybrid.roles] == [
        (r.role_id, r.score, r.items) for r in plain.roles
    ]


def test_role_fit_is_a_number_per_role_and_sits_beside_readiness(index: SemanticIndex) -> None:
    r = reading()
    fit = role_fit(index, r.text, r.sections)
    assert set(fit) == {role.id for role in CATALOGUE.roles}
    assert all(-1.0 <= v <= 1.0 for v in fit.values())
    result = analyze(RESUME, [], semantic=index)
    assert all(role.semantic_fit == fit[role.role_id] for role in result.roles)


# --------------------------------------------------------------------------- job match

JD = (
    "Content Writer\n\nRequirements\n- Writing articles, blogs and captions for social media\n"
    "- Editing product descriptions for clients\n- Python scripting for small tools\n\n"
    "Nice to have\n- Experience with the college or student media\n" + "x" * 120
)


def test_job_match_gets_overall_similarity_and_a_best_sentence_per_requirement(
    index: SemanticIndex,
) -> None:
    skills = [SkillStrength(skill_id=s.id, strength=s.strength) for s in reading().skills]
    base = match_job_description(JD, skills)
    assert base.semantic_similarity is None
    assert all(req.semantic_best is None for req in base.requirements)
    result = add_jd_semantics(base, index, JD, RESUME)
    assert result.semantic_similarity is not None and 0.0 < result.semantic_similarity <= 1.0
    clean = normalize(RESUME)
    best = [r.semantic_best for r in result.requirements if r.semantic_best]
    assert best
    for sentence in best:
        assert clean[sentence.start : sentence.end] == sentence.sentence
    # The rule result is untouched.
    assert result.match_percent == base.match_percent
    assert [r.status for r in result.requirements] == [r.status for r in base.requirements]


def test_job_match_without_resume_text_has_no_semantic_fields() -> None:
    client = TestClient(app)
    body = {"jd_text": JD, "skills": []}
    data = client.post("/jd-match", json=body).json()
    assert data["semantic_similarity"] is None
    assert all(r["semantic_best"] is None for r in data["requirements"])


# --------------------------------------------------------------------------- privacy and startup


def test_the_layer_logs_nothing(index: SemanticIndex, caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.DEBUG):
        analyze(RESUME, [], semantic=index)
        add_jd_semantics(match_job_description(JD, []), index, JD, RESUME)
    assert "Writing articles" not in caplog.text and "asha.rao" not in caplog.text


def test_a_missing_model_stops_startup_when_the_flag_is_on(
    monkeypatch: pytest.MonkeyPatch, tmp_path
) -> None:
    monkeypatch.setenv("ML_SEMANTIC_ENABLED", "true")
    monkeypatch.setattr("app.pipeline.semantic.SEMANTIC_MODEL_DIR", tmp_path / "missing")
    with pytest.raises(FileNotFoundError), TestClient(app):
        pass


def test_the_flag_off_starts_without_loading_a_model(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("ML_SEMANTIC_ENABLED", raising=False)
    monkeypatch.setattr("app.pipeline.semantic.SEMANTIC_MODEL_DIR", SEMANTIC_MODEL_DIR / "nope")
    with TestClient(app) as client:
        assert client.get("/health").status_code == 200
        out = client.post("/analyze", json={"text": RESUME}).json()
    assert out["semantic_suggestions"] == []


# --------------------------------------------------------------------------- the two switches


def serve(
    monkeypatch: pytest.MonkeyPatch, index: SemanticIndex, skills: str, similarity: str
) -> None:
    """Behave as a running service that loaded `index`, with the two flags set as given."""
    monkeypatch.setenv("ML_SEMANTIC_ENABLED", skills)
    monkeypatch.setenv("ML_SEMANTIC_SIMILARITY_ENABLED", similarity)
    monkeypatch.setattr("app.pipeline.analyze.active_index", lambda: index)
    monkeypatch.setattr("app.main.active_index", lambda: index)


def test_similarity_only_gives_role_fit_and_no_skill_suggestions(
    monkeypatch: pytest.MonkeyPatch, index: SemanticIndex
) -> None:
    serve(monkeypatch, index, skills="false", similarity="true")
    result = analyze(RESUME, [])
    assert result.semantic_suggestions == []
    assert all(role.semantic_fit is not None for role in result.roles)


def test_skill_suggestions_only_gives_no_role_fit(
    monkeypatch: pytest.MonkeyPatch, index: SemanticIndex
) -> None:
    serve(monkeypatch, index, skills="true", similarity="false")
    result = analyze(RESUME, [])
    assert result.semantic_suggestions
    assert all(role.semantic_fit is None for role in result.roles)


def test_job_match_similarity_follows_its_own_flag(
    monkeypatch: pytest.MonkeyPatch, index: SemanticIndex
) -> None:
    body = {"jd_text": JD, "skills": [], "resume_text": RESUME}
    with TestClient(app) as client:
        serve(monkeypatch, index, skills="false", similarity="true")
        on = client.post("/jd-match", json=body).json()
        serve(monkeypatch, index, skills="true", similarity="false")
        off = client.post("/jd-match", json=body).json()
    assert on["semantic_similarity"] is not None
    assert off["semantic_similarity"] is None


def test_similarity_is_on_unless_switched_off(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.config import semantic_enabled, semantic_similarity_enabled

    monkeypatch.delenv("ML_SEMANTIC_ENABLED", raising=False)
    monkeypatch.delenv("ML_SEMANTIC_SIMILARITY_ENABLED", raising=False)
    assert semantic_enabled() is False
    assert semantic_similarity_enabled() is True
    monkeypatch.setenv("ML_SEMANTIC_SIMILARITY_ENABLED", "false")
    assert semantic_similarity_enabled() is False


# --------------------------------------------------------------------------- the real model


@pytest.mark.skipif(not SEMANTIC_MODEL_DIR.is_dir(), reason="semantic model not downloaded")
def test_the_real_model_finds_a_paraphrased_skill() -> None:
    real = build_index(load_encoder(), TAXONOMY, CATALOGUE)
    text = (
        "PROJECTS\nSales Dashboard\n- Built a Power BI dashboard showing weekly sales by store "
        "for the management team\n- Wrote product descriptions and blog posts for the campaign\n"
        "\nSKILLS\nPython\n" + "x" * 80
    )
    r = read_resume(text, TAXONOMY)
    ids = {s.skill_id for s in select(candidates(real, r.text, r.sections, set()), 0.40)}
    assert "content-writing" in ids
    assert len(real.skills[0]) == 384


def test_torch_threads_come_from_the_same_environment_variable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.config import torch_threads

    monkeypatch.delenv("OMP_NUM_THREADS", raising=False)
    assert torch_threads() is None
    monkeypatch.setenv("OMP_NUM_THREADS", "4")
    assert torch_threads() == 4
    for junk in ("", "0", "-2", "four"):
        monkeypatch.setenv("OMP_NUM_THREADS", junk)
        assert torch_threads() is None
