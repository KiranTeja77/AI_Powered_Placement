"""Engine configurations that the evaluation script can score.

An engine takes resume text and returns the skills it counts, as {skill id: grade}. Later phases add
entries here (rules plus semantic, plus NER, and so on) so every configuration is scored by the same
code on the same held-out set.
"""

import json
from collections.abc import Callable
from functools import cache
from pathlib import Path

from app.config import NER_PATH
from app.data import load_data
from app.pipeline.analyze import analyze
from app.pipeline.ner import NerModel
from app.pipeline.ner import load_model as load_ner
from app.pipeline.normalize import normalize
from app.pipeline.semantic import SemanticIndex, build_index, load_encoder

Engine = Callable[[str], dict[str, str]]


def rules(text: str) -> dict[str, str]:
    """The rule engine as it ships: detected skills only. Possible (fuzzy) skills do not count."""
    result = analyze(text, [])
    return {s.id: s.grade for s in result.skills if s.status == "detected"}


ENGINES: dict[str, Engine] = {"rules": rules}


@cache
def semantic_index() -> SemanticIndex:
    """The pinned embedding model and the embedded taxonomy, built once per process."""
    taxonomy, catalogue = load_data()
    return build_index(load_encoder(), taxonomy, catalogue)


def rules_plus_semantic(text: str) -> dict[str, str]:
    """Rules plus every semantic suggestion, as if the student confirmed all of them.

    In the product a suggestion counts only after confirmation, so this is the best case for the
    layer's recall and the worst case for its precision.
    """
    result = analyze(text, [], semantic=semantic_index())
    found = {s.id: s.grade for s in result.skills if s.status == "detected"}
    for suggestion in result.semantic_suggestions:
        found.setdefault(suggestion.skill_id, suggestion.grade)
    return found


ENGINES["rules+semantic"] = rules_plus_semantic


# --------------------------------------------------------------------------- Phase 4: NER
# The NER layer's thresholds are tuned on ml/dev only (ml/ner/tune.py) and read from
# ml/ner/results/tuning.json. Scoring on ml/eval never changes them.


@cache
def ner_model() -> NerModel:
    taxonomy, _ = load_data()
    model = load_ner(NER_PATH, taxonomy)
    tuning = Path(__file__).parent.parent / "ner" / "results" / "tuning.json"
    if tuning.exists():
        chosen = json.loads(tuning.read_text(encoding="utf-8"))["chosen"]
        model.min_confidence = chosen["min_confidence"]
        model.fuzzy_threshold = chosen["fuzzy_threshold"]
    return model


def ner_only(text: str) -> dict[str, str]:
    """Every taxonomy skill the NER model marks, as if all of them were confirmed. No rules."""
    model = ner_model()
    result = analyze(text, [], ner=model)  # for the sections only; its skills are not used
    found: dict[str, str] = {}
    for hit in model.read(normalize(text), result.sections):
        if hit.skill_id is None:
            continue
        grade = "applied" if hit.section in ("projects", "experience") else "listed"
        if found.get(hit.skill_id) != "applied":
            found[hit.skill_id] = grade
    return found


def rules_plus_ner(text: str) -> dict[str, str]:
    """Rules plus every NER suggestion, as if the student confirmed all of them."""
    result = analyze(text, [], ner=ner_model())
    found = {s.id: s.grade for s in result.skills if s.status == "detected"}
    for suggestion in result.ner_suggestions:
        found.setdefault(suggestion.skill_id, suggestion.grade)
    return found


def rules_semantic_ner(text: str) -> dict[str, str]:
    result = analyze(text, [], semantic=semantic_index(), ner=ner_model())
    found = {s.id: s.grade for s in result.skills if s.status == "detected"}
    for semantic in result.semantic_suggestions:
        found.setdefault(semantic.skill_id, semantic.grade)
    for suggestion in result.ner_suggestions:
        found.setdefault(suggestion.skill_id, suggestion.grade)
    return found


ENGINES["ner"] = ner_only
ENGINES["rules+ner"] = rules_plus_ner
ENGINES["rules+semantic+ner"] = rules_semantic_ner
