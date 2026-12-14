"""Resume category prediction: a classifier trained on public resume data (Phase 3).

The classifier's training text was lowercased with punctuation deleted, so `clean_text` does the
same to a student's resume before predicting. Training and serving share this one function.
"""

import re

_LINK = re.compile(r"(https?://\S+|www\.\S+|\S+@\S+\.\S+)")
_PUNCTUATION = re.compile(r"[^\w\s]")


def clean_text(text: str) -> str:
    """Lowercase, drop links and e-mail addresses, delete punctuation, collapse white space.

    Punctuation is deleted, not replaced by a space, to match the training data ("node.js" becomes
    "nodejs", "2016-2018" becomes "20162018").
    """
    lowered = _LINK.sub(" ", text.lower())
    return " ".join(_PUNCTUATION.sub("", lowered).split())


# --------------------------------------------------------------------------- the trained model
# Loaded once at startup when ML_CLASSIFIER_ENABLED is on, never per request.

from dataclasses import dataclass  # noqa: E402
from functools import cached_property  # noqa: E402
from pathlib import Path  # noqa: E402
from typing import Any  # noqa: E402

import numpy as np  # noqa: E402

from app.schemas import CategoryScore, CategoryWord, PredictedCategory  # noqa: E402

# Shown with every prediction: the model is trained on US resumes with job-title labels.
NOTE = (
    "Trained on public resume data (ResumeAtlas, mostly US job titles). Its categories do not map "
    "one-to-one to the roles in this tool, so read it as a rough signal, not a verdict."
)
TOP_CATEGORIES = 3
TOP_WORDS = 8
MIN_WORDS = 30  # shorter text gives a meaningless prediction


@dataclass(frozen=True)
class CategoryModel:
    """A fitted TF-IDF vectoriser and linear classifier, with labels in the classifier's order."""

    vectorizer: Any
    base: Any  # linear model with coef_, used to explain the prediction
    scorer: Any  # estimator with predict_proba: the base model itself, or a calibrated copy
    labels: tuple[str, ...]
    kind: str
    meta: dict

    def predict(self, text: str) -> PredictedCategory | None:
        cleaned = clean_text(text)
        if len(cleaned.split()) < MIN_WORDS:
            return None
        x = self.vectorizer.transform([cleaned])
        probabilities = self.scorer.predict_proba(x)[0]
        order = np.argsort(probabilities)[::-1][:TOP_CATEGORIES]
        top = int(order[0])
        return PredictedCategory(
            categories=[
                CategoryScore(label=self.labels[i], probability=round(float(probabilities[i]), 4))
                for i in order
            ],
            top_words=self._words(x, top),
            note=NOTE,
            model=str(self.meta.get("name", self.kind)),
        )

    @cached_property
    def _names(self) -> Any:
        # Building this array of 60,000 strings costs about 100 ms, so it is built once.
        return self.vectorizer.get_feature_names_out()

    def _words(self, x: Any, class_index: int) -> list[CategoryWord]:
        """The words of this resume that pushed the most toward the predicted category."""
        row = x.tocoo()
        weights = self.base.coef_[class_index][row.col] * row.data
        names = self._names
        order = np.argsort(weights)[::-1][:TOP_WORDS]
        return [
            CategoryWord(word=str(names[row.col[i]]), weight=round(float(weights[i]), 4))
            for i in order
            if weights[i] > 0
        ]


def load_model(path: Path) -> CategoryModel:
    """Load the saved model. A missing file stops start-up, not just this layer."""
    import joblib  # type: ignore[import-untyped]

    if not path.is_file():
        raise FileNotFoundError(f"Category model not found at {path}.")
    bundle = joblib.load(path)
    return CategoryModel(
        vectorizer=bundle["vectorizer"],
        base=bundle["base"],
        scorer=bundle["scorer"],
        labels=tuple(bundle["labels"]),
        kind=bundle["kind"],
        meta=bundle["meta"],
    )


_active: CategoryModel | None = None


def active_model() -> CategoryModel | None:
    return _active


def set_active_model(model: CategoryModel | None) -> None:
    global _active
    _active = model
