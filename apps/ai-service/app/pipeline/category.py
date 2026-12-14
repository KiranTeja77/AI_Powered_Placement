"""Resume category prediction: a classifier trained on public resume data (Phase 3).

The classifier's training text was lowercased with punctuation deleted, so `clean_text` does the
same to a student's resume before predicting. It also strips personal and boilerplate strings
(e-mail addresses and fragments, links, phone numbers, any token with five or more digits, street
addresses), so none can become a vocabulary word or a prediction signal. Training and serving share
this function. Person names are removed too, but only at training time (ml/classifier/privacy.py).
"""

import re

_LINK = re.compile(r"(https?://\S+|www\.\S+|\S+@\S+\.\S+)")
_PUNCTUATION = re.compile(r"[^\w\s]")

_NOT_A_YEAR = r"\b(?!(?:19|20)\d\d\b)\d{1,5}"  # years (19xx, 20xx) are not house numbers
# "100 montgomery street", "123 w abc st": clear street words may follow up to three words.
_ADDRESS = re.compile(
    rf"{_NOT_A_YEAR}\s+(?:[a-z]+\s+){{1,3}}(?:street|st|avenue|ave|road|rd|boulevard|blvd|highway|hwy)\b"
)
# "4974 colonial drive": words that are also ordinary English ("drive sales") follow only one word.
_ADDRESS_SHORT = re.compile(
    rf"{_NOT_A_YEAR}\s+[a-z]+\s+(?:lane|ln|drive|dr|court|ct|place|pl|way)\b"
)
_STREET_NAME = re.compile(r"\b[a-z]+\s+(?:street|avenue|boulevard|blvd)\b")
_UNIT = re.compile(r"\b(?:po box|p o box|suite|apt|apartment|unit)\s+\w*\d\w*\b")
_PHONE = re.compile(r"\b\d{3}\s+\d{3}\s+\d{4}\b")
# A web or e-mail address after punctuation was deleted: "janedoegmailcom", "wwwexamplecom".
_SITE = re.compile(r"[a-z0-9]{6,}(?:com|net|org|edu|gov)")
_PROFILE = re.compile(r"(?:linkedin|github|twitter|facebook|instagram)com\w*")
_PROVIDERS = frozenset({"gmail", "yahoo", "hotmail", "aol", "icloud"})
MAX_DIGITS = (
    4  # a token with more digits than this is an identifier, a phone number or a date range
)


def personal_token(token: str) -> bool:
    """True for a token the classifier must never see: it could identify someone or a template."""
    return (
        sum(c.isdigit() for c in token) > MAX_DIGITS
        or token in _PROVIDERS
        or token.startswith("www")
        or _SITE.fullmatch(token) is not None
        or _PROFILE.fullmatch(token) is not None
    )


def strip_personal(text: str) -> str:
    """Remove addresses, phone numbers, site and e-mail fragments and long digit strings.

    Works on lowercase text with punctuation already deleted.
    """
    for pattern in (_ADDRESS, _ADDRESS_SHORT, _UNIT, _PHONE, _STREET_NAME):
        text = pattern.sub(" ", text)
    return " ".join(t for t in text.split() if not personal_token(t))


def clean_text(text: str) -> str:
    """Lowercase, drop links and e-mail addresses, delete punctuation, strip personal strings.

    Punctuation is deleted, not replaced by a space, to match the training data ("node.js" becomes
    "nodejs", "2016-2018" becomes "20162018", which is then dropped as a long digit string).
    """
    lowered = _LINK.sub(" ", text.lower())
    return strip_personal(" ".join(_PUNCTUATION.sub("", lowered).split()))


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
