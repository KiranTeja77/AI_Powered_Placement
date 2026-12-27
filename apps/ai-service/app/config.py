"""Constants shared across the analyzer."""

import os
from pathlib import Path

# Bump when the pipeline's behaviour changes, so stored results can be told apart.
ENGINE_VERSION = "1.4.0"

MIN_TEXT_CHARS = 200
MAX_TEXT_CHARS = 20_000
MAX_JD_CHARS = 8_000

# A must-have is worth twice a nice-to-have when scoring a job description match.
JD_WEIGHTS = {"must": 2, "nice": 1}

# Fuzzy matches below this RapidFuzz ratio are ignored; at or above it they are "possible" only.
FUZZY_THRESHOLD = 90.0

# Strength of evidence. A skill used in a project or job counts fully; one only listed counts half.
STRENGTH_APPLIED = 1.0
STRENGTH_LISTED = 0.5

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

# --------------------------------------------------------------------------- optional ML layers
# Every ML layer is off unless its flag is set, and with every flag off the analyzer behaves exactly
# as the rule engine alone.


def flag(name: str, default: bool = False) -> bool:
    raw = os.environ.get(name)
    if raw is None or not raw.strip():
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def semantic_enabled() -> bool:
    """Skill suggestions from sentence similarity. Off: they lowered F1 (ml-report, section 2)."""
    return flag("ML_SEMANTIC_ENABLED")


def semantic_similarity_enabled() -> bool:
    """Meaning-level scores: role fit, job description similarity and best-matching sentence per
    requirement. On by default. They sit beside the rule-based numbers and never replace them."""
    return flag("ML_SEMANTIC_SIMILARITY_ENABLED", default=True)


def classifier_enabled() -> bool:
    """The trained resume category classifier (Phase 3). Off unless switched on."""
    return flag("ML_CLASSIFIER_ENABLED")


def ner_enabled() -> bool:
    """The trained skill NER model (Phase 4). Off unless switched on."""
    return flag("ML_NER_ENABLED")


def torch_threads() -> int | None:
    """Thread count for torch, from OMP_NUM_THREADS, or None to leave torch's default.

    Torch defaults to every logical CPU. Inside a Docker VM that oversubscribes the physical cores
    and was measured at several times slower than 4 threads (docs/ml-report.md, section 2).
    """
    raw = os.environ.get("OMP_NUM_THREADS", "").strip()
    return int(raw) if raw.isdigit() and int(raw) > 0 else None


def semantic_model_needed() -> bool:
    return semantic_enabled() or semantic_similarity_enabled()


# The trained category classifier, saved by ml/classifier/final.py and baked into the image.
CLASSIFIER_PATH = Path(
    os.environ.get(
        "CLASSIFIER_PATH",
        str(Path(__file__).resolve().parent.parent / "models" / "classifier" / "classifier.joblib"),
    )
)

# The trained skill NER pipeline, saved by ml/ner/train.py and baked into the image.
NER_PATH = Path(
    os.environ.get(
        "NER_PATH", str(Path(__file__).resolve().parent.parent / "models" / "ner" / "model-best")
    )
)

# Pre-trained sentence embedding model (Apache-2.0, 384 dimensions), pinned in app/model_pin.py and
# baked into the image at build time by scripts/fetch_semantic_model.py: nothing is downloaded at
# runtime.
SEMANTIC_MODEL_DIR = Path(
    os.environ.get(
        "SEMANTIC_MODEL_DIR",
        str(Path(__file__).resolve().parent.parent / "models" / "hf" / "all-MiniLM-L6-v2"),
    )
)

# A skill the rules did not find becomes an AI suggestion when a sentence of the resume is at least
# this similar to it (cosine, 0 to 1). The threshold, minimum words and per-sentence cap were chosen
# on the development set (ml/dev, `python -m ml.semantic.tune`), never on ml/eval.
SEMANTIC_THRESHOLD = float(os.environ.get("SEMANTIC_THRESHOLD", "0.475"))
# At most this many suggestions per sentence, and in total, so one vague sentence cannot flood
# the list.
SEMANTIC_PER_SENTENCE = 1
# Sentences with fewer words than this are ignored when looking for skills (mostly titles).
SEMANTIC_MIN_WORDS = int(os.environ.get("SEMANTIC_MIN_WORDS", "4"))
SEMANTIC_MAX_SUGGESTIONS = 15

# --------------------------------------------------------------------------- generative layer
# The career advisor asks a language model about the *structured* analysis (never the resume text).


def llm_enabled() -> bool:
    """The career advisor. Off unless switched on and a key is set."""
    return flag("LLM_ENABLED")


GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "").strip() or "gemini-3.8-flash"
# Shorter than the API's wait for the analyzer (AI_SERVICE_TIMEOUT, 20 s), so a slow model is a
# "temporarily unavailable" card rather than a failed request.
GEMINI_TIMEOUT_SECONDS = float(os.environ.get("GEMINI_TIMEOUT_SECONDS", "15"))

# What the advisor may be shown: enough to ground the answer, and no more.
ADVICE_MAX_SKILLS = 60
ADVICE_SNIPPETS_PER_SKILL = 2
ADVICE_SNIPPET_CHARS = 240
ADVICE_MAX_RECOMMENDATIONS = 5
ADVICE_MIN_QUOTE_CHARS = 8

# Readiness (0 to 100) that a catalogue role needs for each fit level. The model may write a lower
# level, never a higher one: the rule engine decides what the numbers allow.
ADVICE_STRONG_MIN_READINESS = 60.0
ADVICE_POSSIBLE_MIN_READINESS = 35.0
# A role outside the catalogue has no readiness, so it is capped at "possible" unless at least this
# many of the skills its reasons cite are graded "applied".
ADVICE_OUTSIDE_STRONG_MIN_APPLIED = 3
# Reasons may only rest on evidence from these sections. A summary or objective states what a
# student hopes for ("eager to learn X"), not what they have done.
ADVICE_EVIDENCE_SECTIONS = frozenset(
    {"projects", "experience", "skills", "education", "certifications"}
)

# --------------------------------------------------------------------------- resume file extraction
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_UPLOAD_PAGES = 4
# A PDF page with fewer characters than this has no usable text layer and goes to OCR.
MIN_PAGE_TEXT_CHARS = 50
OCR_DPI = 300
# An OCR line whose mean word confidence (0 to 100) is below this is flagged for review.
OCR_LOW_CONFIDENCE = 60.0
# Images larger than this are refused rather than decoded (a decompression-bomb guard).
MAX_IMAGE_PIXELS = 40_000_000
# A DOCX may expand to at most this many bytes when unzipped.
MAX_DOCX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024
