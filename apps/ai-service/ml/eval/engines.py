"""Engine configurations that the evaluation script can score.

An engine takes resume text and returns the skills it counts, as {skill id: grade}. Later phases add
entries here (rules plus semantic, plus NER, and so on) so every configuration is scored by the same
code on the same held-out set.
"""

from collections.abc import Callable

from app.pipeline.analyze import analyze

Engine = Callable[[str], dict[str, str]]


def rules(text: str) -> dict[str, str]:
    """The rule engine as it ships: detected skills only. Possible (fuzzy) skills do not count."""
    result = analyze(text, [])
    return {s.id: s.grade for s in result.skills if s.status == "detected"}


ENGINES: dict[str, Engine] = {"rules": rules}
