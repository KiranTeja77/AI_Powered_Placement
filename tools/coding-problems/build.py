"""Builds the starter coding problems for PlaceWise.

Every file in problems/ is one original problem: its statement, its sample inputs, a generator for the
hidden inputs, and a reference solution in Python. The expected outputs are never typed by hand. They
are produced by running the reference solution on every input.

    python tools/coding-problems/build.py            # writes the seed file
    python tools/coding-problems/build.py --check    # fails if the seed file is out of date

The seed file is apps/api/src/main/resources/seed/coding_problems.json. Hidden tests live in it, so it
is read by the API only and never served to a browser.
"""

from __future__ import annotations

import importlib.util
import json
import random
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SEED = HERE.parent.parent / "apps/api/src/main/resources/seed/coding_problems.json"
DIFFICULTIES = {"easy": 16, "medium": 18, "hard": 6}
TOPICS = {"arrays", "strings", "hashing", "two-pointers", "stack", "binary-search", "trees", "graphs", "dp", "greedy"}
SAMPLES = (2, 3)
HIDDEN = (8, 15)
MAX_INPUT = 60_000  # the code runner refuses a request body of about 100 KB, and JSON escaping grows it


def load(path: Path):
    spec = importlib.util.spec_from_file_location(f"problem_{path.stem}", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def build() -> dict:
    problems = []
    for path in sorted((HERE / "problems").glob("*.py")):
        m = load(path)
        meta = m.META
        key = meta["key"]
        rng = random.Random(key)
        samples = [(text, note) for text, note in m.SAMPLES]
        hidden = list(m.hidden(rng))
        assert meta["difficulty"] in DIFFICULTIES, key
        assert set(meta["topics"]) <= TOPICS, key
        assert SAMPLES[0] <= len(samples) <= SAMPLES[1], f"{key}: {len(samples)} samples"
        assert HIDDEN[0] <= len(hidden) <= HIDDEN[1], f"{key}: {len(hidden)} hidden tests"
        tests = []
        for text, note in samples:
            tests.append({"sample": True, "input": text, "output": m.solve(text), "explanation": note})
        seen = {t["input"] for t in tests}
        for text in hidden:
            assert len(text) <= MAX_INPUT, f"{key}: a test is {len(text)} characters"
            assert text not in seen, f"{key}: a hidden test repeats another"
            seen.add(text)
            tests.append({"sample": False, "input": text, "output": m.solve(text), "explanation": None})
        problems.append({
            "key": key,
            "title": meta["title"],
            "statement": meta["statement"].strip() + "\n",
            "constraints": "\n".join(meta["constraints"]),
            "difficulty": meta["difficulty"],
            "topics": meta["topics"],
            "similarUrl": meta.get("similar"),
            "tests": tests,
        })
    counts = {d: sum(1 for p in problems if p["difficulty"] == d) for d in DIFFICULTIES}
    assert counts == DIFFICULTIES, f"difficulty mix is {counts}, expected {DIFFICULTIES}"
    covered = {t for p in problems for t in p["topics"]}
    assert covered == TOPICS, f"topics not covered: {TOPICS - covered}"
    assert len({p["key"] for p in problems}) == len(problems), "a key is used twice"
    return {"problems": problems}


def render(data: dict) -> str:
    return json.dumps(data, indent=1, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    text = render(build())
    if "--check" in sys.argv:
        if not SEED.exists() or SEED.read_text(encoding="utf-8") != text:
            sys.exit("coding_problems.json is out of date: run tools/coding-problems/build.py")
        print("coding_problems.json is up to date")
    else:
        SEED.write_text(text, encoding="utf-8", newline="\n")
        data = json.loads(text)
        print(f"wrote {len(data['problems'])} problems, {SEED.stat().st_size // 1024} KB")
