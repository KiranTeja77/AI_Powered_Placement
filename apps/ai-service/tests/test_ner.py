"""The NER layer: the text view, mapping to the taxonomy, suggestions, and the trained model.

The unit tests use a stand-in model object (no spaCy pipeline); the last group loads the real
pipeline from models/ner and is skipped when it has not been trained.
"""

import pytest

from app.config import NER_PATH
from app.data import load_data
from app.pipeline import ner
from app.pipeline.analyze import analyze
from app.pipeline.ner import Hit, NerModel, normalize_words, view

TAXONOMY, _ = load_data()


def stand_in() -> NerModel:
    return NerModel(None, TAXONOMY)


def test_phrases_are_normalized_like_the_training_text() -> None:
    assert normalize_words("Node.js") == ["nodejs"]
    assert normalize_words("CI/CD pipelines") == ["cicd", "pipelines"]
    assert normalize_words("C++") == ["c"]
    assert normalize_words("(  )") == []


def test_view_lowercases_deletes_punctuation_and_keeps_positions() -> None:
    text = "Built APIs with Node.js, Express; deployed on AWS."
    words = view(text)
    assert [w.text for w in words] == [
        "built",
        "apis",
        "with",
        "nodejs",
        "express",
        "deployed",
        "on",
        "aws",
    ]
    for word in words:
        original = text[word.start : word.end]
        assert "".join(c for c in original.lower() if c.isalnum()) == word.text.replace("_", "")


def test_view_splits_list_separators_and_drops_contact_strings() -> None:
    text = "Skills: Python|SQL, Git (basics) jane@example.com https://x.dev 9876543210"
    words = [w.text for w in view(text)]
    assert words == ["skills", "python", "sql", "git", "basics"]


def test_mapping_is_exact_then_fuzzy_then_none() -> None:
    model = stand_in()
    assert (
        model.map_phrase("postgresql") == ("postgresql", "exact")
        or model.map_phrase("postgresql")[1] == "exact"
    )
    skill_id, via = model.map_phrase("kubernets")
    assert via == "fuzzy" and skill_id is not None
    model.fuzzy_threshold = 100.0
    assert model.map_phrase("kubernets") == (None, "none")
    assert model.map_phrase("quantum basketry") == (None, "none")


def _hit(text: str, start: int, skill_id: str | None, confidence: float = 0.9) -> Hit:
    return Hit(text, start, start + len(text), confidence, skill_id, "exact", "projects")


def test_suggestions_skip_skills_the_rules_found_and_carry_evidence() -> None:
    text = "Built a service in Rust and used Docker for deployment.\nLed a team."
    docker = text.index("Docker")
    hits = [_hit("Docker", docker, "docker"), _hit("Rust", text.index("Rust"), "rust")]
    found = ner.suggestions(hits, text, TAXONOMY, known_ids={"rust"})
    assert [s.skill_id for s in found] == ["docker"]
    suggestion = found[0]
    assert text[suggestion.mention_start : suggestion.mention_end] == "Docker"
    assert text[suggestion.start : suggestion.end] == suggestion.sentence
    assert "Docker" in suggestion.sentence and "Led a team" not in suggestion.sentence
    assert suggestion.grade == "applied" and suggestion.source == "ner"


def test_the_best_mention_of_a_skill_wins() -> None:
    text = "docker here and Docker there"
    hits = [_hit("docker", 0, "docker", 0.55), _hit("Docker", text.index("Docker"), "docker", 0.95)]
    (only,) = ner.suggestions(hits, text, TAXONOMY, known_ids=set())
    assert only.confidence == 0.95 and only.mention == "Docker"


def test_unmapped_phrases_become_candidates_not_suggestions() -> None:
    text = "Used Zorblax Studio daily. Also zorblax studio again."
    hits = [_hit("Zorblax Studio", 5, None, 0.8), _hit("zorblax studio", 37, None, 0.7)]
    assert ner.suggestions(hits, text, TAXONOMY, known_ids=set()) == []
    (candidate,) = ner.candidates(hits, text)
    assert candidate.text == "Zorblax Studio" and candidate.count == 2
    assert candidate.confidence == 0.8


def test_sentence_stays_on_one_line_and_is_short() -> None:
    text = "first line\n" + "word " * 200 + "Docker " + "word " * 200 + "\nlast line"
    start = text.index("Docker")
    sentence, s, e = ner.sentence_around(text, start, start + 6)
    assert "\n" not in sentence and len(sentence) <= 320 and text[s:e] == sentence


def test_the_layer_is_off_without_a_model() -> None:
    result = analyze("Python developer. " * 20, [])
    assert result.ner_suggestions == [] and result.skill_candidates == []


needs_model = pytest.mark.skipif(not NER_PATH.exists(), reason="NER model not trained")


@needs_model
def test_the_trained_model_finds_skills_and_points_at_the_text() -> None:
    model = ner.load_model(NER_PATH, TAXONOMY)
    text = (
        "Projects\nBuilt a REST service with Spring Boot and PostgreSQL, containerised with "
        "Docker and deployed through Jenkins pipelines.\nSkills: Java, SQL, Git, Kubernetes"
    )
    result = analyze(text, [], ner=model)
    for item in result.ner_suggestions:
        assert text[item.mention_start : item.mention_end] == item.mention
        assert text[item.start : item.end] == item.sentence
        assert 0 < item.confidence <= 1
    hits = model.read(text, result.sections)
    assert {h.text.lower() for h in hits} & {"docker", "postgresql", "jenkins", "java"}


@needs_model
def test_the_saved_model_keeps_no_training_strings() -> None:
    import json

    strings = json.loads((NER_PATH / "vocab" / "strings.json").read_text(encoding="utf-8"))
    assert len(strings) <= 10  # spaCy would write every word of the training text here
