"""What does the classifier say about our own resumes? Informational, never used to tune anything.

    uv run python -m ml.classifier.synthetic_check

Runs the saved model on the 40 evaluation and 15 development resumes (synthetic, Indian engineering
style) and writes each prediction next to the resume's branch. The training data is US resumes with
job-title labels, so this shows how far the model's categories carry over, not an accuracy.
"""

import json
import statistics
import time
from pathlib import Path

from app.config import CLASSIFIER_PATH
from app.pipeline.category import load_model
from ml.eval.evaluate import SETS, load_labels

OUT = Path(__file__).parent / "results" / "synthetic_predictions.json"


def main() -> None:
    model = load_model(CLASSIFIER_PATH)
    rows = []
    times = []
    for set_name, data in SETS.items():
        for key, label in load_labels(data).items():
            text = (data / "resumes" / f"{key}.txt").read_text(encoding="utf-8")
            started = time.perf_counter()
            result = model.predict(text)
            times.append((time.perf_counter() - started) * 1000)
            rows.append(
                {
                    "set": set_name,
                    "resume": key,
                    "branch": label["branch"],
                    "top3": [(c.label, c.probability) for c in result.categories]
                    if result
                    else None,
                }
            )
    OUT.write_text(json.dumps(rows, indent=2) + "\n", encoding="utf-8")
    by_branch: dict[str, list[str]] = {}
    for r in rows:
        if r["top3"]:
            by_branch.setdefault(r["branch"], []).append(r["top3"][0][0])
    for branch, labels in by_branch.items():
        counts = {x: labels.count(x) for x in sorted(set(labels), key=labels.count, reverse=True)}
        print(f"{branch} ({len(labels)}): {dict(list(counts.items())[:6])}")
    print(f"predict: p50 {statistics.median(times):.1f} ms, max {max(times):.1f} ms")


if __name__ == "__main__":
    main()
