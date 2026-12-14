"""The category classifier's serving code, tested with a tiny model trained inside the test.

The real model is a 17 MB file trained on public resume data; these tests do not need it. One
test at the end uses it and is skipped when the file is missing.
"""

import random

import joblib
import numpy as np
import pytest
from fastapi.testclient import TestClient
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

from app.config import CLASSIFIER_PATH
from app.main import app
from app.pipeline.analyze import analyze
from app.pipeline.category import (
    MIN_WORDS,
    NOTE,
    CategoryModel,
    active_model,
    clean_text,
    load_model,
)

WORDS = {
    "Software": "python java backend api sql server database code developer deployment testing",
    "Civil": "bridge concrete site survey structural beam construction civil drawings load",
    "Marketing": "marketing brand content campaign social media audience writing copy launch",
}


def toy_model() -> CategoryModel:
    rng = random.Random(7)
    texts, labels = [], []
    for label, vocabulary in WORDS.items():
        pool = vocabulary.split()
        for _ in range(30):
            texts.append(" ".join(rng.choice(pool) for _ in range(45)))
            labels.append(label)
    vectorizer = TfidfVectorizer(stop_words="english", min_df=1, sublinear_tf=True)
    x = vectorizer.fit_transform(texts)
    base = LogisticRegression(C=10, max_iter=200).fit(x, labels)
    return CategoryModel(
        vectorizer, base, base, tuple(str(c) for c in base.classes_), "toy", {"name": "toy"}
    )


RESUME = (
    "Asha Rao asha.rao@example.com\n"
    "PROJECTS\nBuilt a backend api in Python and Java with a sql database and server deployment. "
    "Wrote code and testing for the developer team, and a database schema for the server. "
    "The api handled sql queries, python scripts, java services and deployment tooling every week "
    "for the whole developer group across several projects."
)


# --------------------------------------------------------------------------- cleaning


def test_clean_text_matches_the_training_data() -> None:
    text = "Built APIs in Node.js & C++ (2016-2018). See https://x.io/me or mail a.b@c.com now!"
    assert clean_text(text) == "built apis in nodejs c 20162018 see or mail now"


def test_clean_text_collapses_white_space_and_is_idempotent() -> None:
    once = clean_text("  Python,\n\n  SQL\t and   Java  ")
    assert once == "python sql and java"
    assert clean_text(once) == once


# --------------------------------------------------------------------------- the prediction


def test_prediction_has_the_top_three_in_order_with_valid_probabilities() -> None:
    result = toy_model().predict(RESUME)
    assert result is not None
    probabilities = [c.probability for c in result.categories]
    assert len(result.categories) == 3
    assert probabilities == sorted(probabilities, reverse=True)
    assert all(0.0 <= p <= 1.0 for p in probabilities)
    assert sum(probabilities) <= 1.0001
    assert result.categories[0].label == "Software"
    assert result.note == NOTE
    assert "do not map" in result.note


def test_explanation_words_come_from_the_resume_and_push_toward_the_prediction() -> None:
    result = toy_model().predict(RESUME)
    assert result is not None and result.top_words
    cleaned = set(clean_text(RESUME).split())
    assert all(set(w.word.split()) <= cleaned for w in result.top_words)
    assert all(w.weight > 0 for w in result.top_words)
    weights = [w.weight for w in result.top_words]
    assert weights == sorted(weights, reverse=True)


def test_text_that_is_too_short_gets_no_prediction() -> None:
    assert toy_model().predict("python sql " * (MIN_WORDS // 4)) is None


# --------------------------------------------------------------------------- inside /analyze


def test_off_by_default_there_is_no_prediction() -> None:
    assert analyze(RESUME, []).predicted_category is None


def test_the_prediction_never_changes_a_rule_result() -> None:
    plain = analyze(RESUME, ["backend-developer"])
    hybrid = analyze(RESUME, ["backend-developer"], classifier=toy_model())
    assert hybrid.predicted_category is not None
    assert hybrid.skills == plain.skills
    assert hybrid.suggestions == plain.suggestions
    assert hybrid.quality == plain.quality
    assert [(r.role_id, r.score, r.items) for r in hybrid.roles] == [
        (r.role_id, r.score, r.items) for r in plain.roles
    ]


def test_service_loads_the_model_once_at_startup_when_the_flag_is_on(
    monkeypatch: pytest.MonkeyPatch, tmp_path
) -> None:
    model = toy_model()
    path = tmp_path / "classifier.joblib"
    joblib.dump(
        {
            "vectorizer": model.vectorizer,
            "base": model.base,
            "scorer": model.scorer,
            "labels": list(model.labels),
            "kind": model.kind,
            "meta": model.meta,
        },
        path,
    )
    monkeypatch.setenv("ML_CLASSIFIER_ENABLED", "true")
    monkeypatch.setattr("app.main.CLASSIFIER_PATH", path)
    with TestClient(app) as client:
        body = client.post("/analyze", json={"text": RESUME}).json()
    assert body["predicted_category"]["categories"][0]["label"] == "Software"
    assert active_model() is None  # shutting down unloads it


def test_a_missing_model_file_stops_startup_when_the_flag_is_on(
    monkeypatch: pytest.MonkeyPatch, tmp_path
) -> None:
    monkeypatch.setenv("ML_CLASSIFIER_ENABLED", "true")
    monkeypatch.setattr("app.main.CLASSIFIER_PATH", tmp_path / "nope.joblib")
    with pytest.raises(FileNotFoundError), TestClient(app):
        pass


def test_the_flag_off_starts_without_the_file(monkeypatch: pytest.MonkeyPatch, tmp_path) -> None:
    monkeypatch.delenv("ML_CLASSIFIER_ENABLED", raising=False)
    monkeypatch.setattr("app.main.CLASSIFIER_PATH", tmp_path / "nope.joblib")
    with TestClient(app) as client:
        body = client.post("/analyze", json={"text": RESUME}).json()
    assert body["predicted_category"] is None


# --------------------------------------------------------------------------- the real model


@pytest.mark.skipif(not CLASSIFIER_PATH.is_file(), reason="classifier model file not present")
def test_the_saved_model_predicts_a_software_resume_as_a_software_field() -> None:
    model = load_model(CLASSIFIER_PATH)
    assert len(model.labels) == 43
    result = model.predict(RESUME * 2)
    assert result is not None
    software = {
        "Java Developer",
        "Python Developer",
        "SQL Developer",
        "DotNet Developer",
        "ETL Developer",
        "Web Designing",
        "Information Technology",
        "Database",
        "Testing",
        "Data Science",
        "DevOps",
        "React Developer",
    }
    assert software & {c.label for c in result.categories}
    assert np.isclose(sum(c.probability for c in result.categories), 1.0, atol=0.5)
    assert result.model.startswith("TF-IDF")
