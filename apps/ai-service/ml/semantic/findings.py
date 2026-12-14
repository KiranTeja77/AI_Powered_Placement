"""List what the semantic layer found on the held-out set, and score it at other thresholds.

    uv run python -m ml.semantic.findings

The thresholds beyond the chosen one are shown for transparency only. Nothing here picks a setting:
the setting was fixed on the development set before this was run.
"""

import json
import sys

from app.config import SEMANTIC_PER_SENTENCE
from app.data import load_data
from app.pipeline.analyze import read_resume
from app.pipeline.semantic import CANDIDATE_FLOOR, candidates, select
from ml.eval.engines import semantic_index
from ml.eval.evaluate import HERE, expected_of, load_labels, prf

SENSITIVITY = [0.40, 0.45, 0.475, 0.50, 0.55, 0.60, 0.65, 0.70]


def main() -> None:
    taxonomy, _ = load_data()
    id_by_name = {s.name: s.id for s in taxonomy.skills}
    labels = load_labels(HERE)
    index = semantic_index()
    per_resume = {}
    for key in labels:
        text = (HERE / "resumes" / f"{key}.txt").read_text(encoding="utf-8")
        reading = read_resume(text, taxonomy)
        known = {s.id for s in reading.skills}
        found = {s.id for s in reading.skills if s.status == "detected"}
        expected, _ = expected_of(labels[key], id_by_name)
        per_resume[key] = (
            reading,
            known,
            found,
            set(expected),
            candidates(index, reading.text, reading.sections, known, CANDIDATE_FLOOR),
        )

    # An optional first argument lists suggestions at another threshold (for examples only).
    listing = float(sys.argv[1]) if len(sys.argv) > 1 else index.threshold
    chosen = []
    for key, (_, _, _, expected, cands) in per_resume.items():
        for s in select(cands, listing, SEMANTIC_PER_SENTENCE):
            chosen.append(
                {
                    "resume": key,
                    "skill": s.name,
                    "similarity": s.similarity,
                    "correct": s.skill_id in expected,
                    "section": s.section,
                    "sentence": s.sentence,
                }
            )

    sensitivity = []
    for threshold in SENSITIVITY:
        tp = fp = fn = added = added_ok = 0
        for _, _, found, expected, cands in per_resume.values():
            extra = {s.skill_id for s in select(cands, threshold, SEMANTIC_PER_SENTENCE)} - found
            union = found | extra
            tp += len(union & expected)
            fp += len(union - expected)
            fn += len(expected - union)
            added += len(extra)
            added_ok += len(extra & expected)
        m = prf(tp, fp, fn)
        sensitivity.append(
            {
                "threshold": threshold,
                "added": added,
                "added_correct": added_ok,
                "precision": m["precision"],
                "recall": m["recall"],
                "f1": m["f1"],
            }
        )
    out = {"threshold": listing, "suggestions": chosen, "sensitivity": sensitivity}
    name = (
        "semantic_findings.json" if listing == index.threshold else "semantic_findings_loose.json"
    )
    (HERE / "results" / name).write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    ok = [c for c in chosen if c["correct"]]
    wrong = len(chosen) - len(ok)
    print(f"Suggestions at {listing}: {len(chosen)}, correct {len(ok)}, wrong {wrong}\n")
    for c in sorted(chosen, key=lambda c: (not c["correct"], -c["similarity"])):
        mark = "OK " if c["correct"] else "BAD"
        where = c["resume"][:14]
        print(f"{mark} {c['similarity']:.3f} {c['skill']:32s} [{where}] {c['sentence'][:80]}")
    print("\nSensitivity (not used to choose):")
    for r in sensitivity:
        print(r)


if __name__ == "__main__":
    main()
