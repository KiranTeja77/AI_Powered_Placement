"""Engine configurations that the evaluation script can score.

An engine takes resume text and returns the skills it counts, as {skill id: grade}. Later phases add
entries here (rules plus semantic, plus NER, and so on) so every configuration is scored by the same
code on the same held-out set.
"""

from collections.abc import Callable
from functools import cache

from app.data import load_data
from app.pipeline.analyze import analyze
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
