"""The held-out evaluation set in ml/eval/ is well formed, and the metric code is right.

This does not score any engine. It only guards the set itself: 40 resumes, every label names a real
skill, every branch is covered, and every resume is a valid analyzer input.
"""

import json
from collections import Counter
from pathlib import Path

from app.config import MAX_TEXT_CHARS, MIN_TEXT_CHARS
from app.data import load_data
from ml.eval.evaluate import prf

EVAL = Path(__file__).parent.parent / "ml" / "eval"
LABELS = json.loads((EVAL / "labels.json").read_text(encoding="utf-8"))["resumes"]
TAXONOMY, _ = load_data()
NAMES = {s.name for s in TAXONOMY.skills}
BRANCHES = {"CSE/IT", "ECE", "EEE", "Mechanical", "Civil", "Non-technical"}


def test_forty_resumes_each_with_a_text_file() -> None:
    assert len(LABELS) == 40
    on_disk = {p.stem for p in (EVAL / "resumes").glob("*.txt")}
    assert on_disk == set(LABELS)


def test_every_label_names_a_real_skill_once() -> None:
    for key, label in LABELS.items():
        applied, listed = label["applied"], label["listed"]
        assert not set(applied) & set(listed), key
        assert len(applied) == len(set(applied)) and len(listed) == len(set(listed)), key
        unknown = [n for n in applied + listed + label.get("indirect", []) if n not in NAMES]
        assert not unknown, f"{key}: {unknown}"
        assert set(label.get("indirect", [])) <= set(applied) | set(listed), key


def test_all_six_branches_are_covered() -> None:
    per_branch = Counter(label["branch"] for label in LABELS.values())
    assert set(per_branch) == BRANCHES
    assert all(n >= 6 for n in per_branch.values())


def test_resumes_are_valid_analyzer_input() -> None:
    for path in (EVAL / "resumes").glob("*.txt"):
        n = len(path.read_text(encoding="utf-8").strip())
        assert MIN_TEXT_CHARS <= n <= MAX_TEXT_CHARS, path.name


def test_the_set_contains_paraphrases_and_typos() -> None:
    indirect = sum(len(label.get("indirect", [])) for label in LABELS.values())
    assert indirect >= 50


def test_prf_matches_a_hand_calculation() -> None:
    m = prf(tp=8, fp=2, fn=4)
    assert (m["precision"], m["recall"]) == (0.8, 0.6667)
    assert m["f1"] == round(2 * 0.8 * (8 / 12) / (0.8 + 8 / 12), 4)
    assert prf(0, 0, 0)["f1"] == 0.0
