"""Choose the NER layer's two thresholds on the development set (ml/dev) and nothing else.

    uv run --group ml python -m ml.ner.tune

Grid: minimum entity confidence x fuzzy-mapping threshold (100 means exact matches only). Each
setting is scored as `rules+ner` on ml/dev by F1; ties go to the higher precision, then to the most
conservative setting (highest confidence, then the strictest fuzzy threshold). The choice is written
to ml/ner/results/tuning.json and read by ml/eval/engines.py. ml/eval is never opened here.
"""

import json
from itertools import product
from pathlib import Path

from ml.eval import engines
from ml.eval.evaluate import SETS, evaluate

CONFIDENCE = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]
FUZZY = [88.0, 92.0, 96.0, 100.0]
RESULTS = Path(__file__).parent / "results"


def main() -> None:
    model = engines.ner_model()
    model.min_confidence, model.fuzzy_threshold = 0.2, 100.0
    rows = []
    baseline = evaluate("rules", SETS["dev"])["overall"]
    for confidence, fuzzy in product(CONFIDENCE, FUZZY):
        model.min_confidence, model.fuzzy_threshold = confidence, fuzzy
        overall = evaluate("rules+ner", SETS["dev"])["overall"]
        rows.append({"min_confidence": confidence, "fuzzy_threshold": fuzzy, **overall})
        print(rows[-1])
    best = max(
        rows, key=lambda r: (r["f1"], r["precision"], r["min_confidence"], r["fuzzy_threshold"])
    )
    chosen = {k: best[k] for k in ("min_confidence", "fuzzy_threshold")}
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / "tuning.json").write_text(
        json.dumps(
            {"dev_rules_only": baseline, "grid": rows, "chosen": chosen, "dev": best}, indent=1
        )
        + "\n",
        encoding="utf-8",
    )
    print("chosen:", chosen, "dev F1", best["f1"], "vs rules-only", baseline["f1"])


if __name__ == "__main__":
    main()
