"""Choose the semantic layer's settings on the DEVELOPMENT set (ml/dev), never on ml/eval.

    uv run python -m ml.semantic.tune

For each candidate setting it scores "rules plus every suggestion at or above the threshold" against
the development labels, and prints the table. The chosen setting maximises F1 of that union; ties go
to the higher threshold and then to fewer suggestions. The choice is written to
ml/dev/results/semantic_tuning.json and then copied by hand into app/config.py.
"""

import json
from dataclasses import replace

from app.pipeline.analyze import read_resume
from app.pipeline.semantic import CANDIDATE_FLOOR, SemanticIndex, candidates, select
from ml.eval.engines import semantic_index
from ml.eval.evaluate import SETS, expected_of, load_labels, prf

DEV = SETS["dev"]
THRESHOLDS = [round(0.25 + 0.025 * i, 3) for i in range(0, 19)]  # 0.25 .. 0.70
MIN_WORDS = [3, 4, 5, 6]
PER_SENTENCE = [1, 2, 3]


def grid(base: SemanticIndex, thresholds: list[float] = THRESHOLDS) -> list[dict]:
    """Score every (min words, per sentence, threshold) setting on the development set."""
    from app.data import load_data

    taxonomy, _ = load_data()
    id_by_name = {s.name: s.id for s in taxonomy.skills}
    labels = load_labels(DEV)
    rows = []
    cache: dict[tuple[int, str], list] = {}
    readings = {}
    for key in labels:
        text = (DEV / "resumes" / f"{key}.txt").read_text(encoding="utf-8")
        readings[key] = read_resume(text, taxonomy)

    for min_words in MIN_WORDS:
        index = replace(base, min_words=min_words)
        for key, reading in readings.items():
            known = {s.id for s in reading.skills}
            cache[(min_words, key)] = candidates(
                index, reading.text, reading.sections, known, CANDIDATE_FLOOR
            )

    for min_words in MIN_WORDS:
        for per_sentence in PER_SENTENCE:
            for threshold in thresholds:
                tp = fp = fn = added_tp = added = 0
                for key, reading in readings.items():
                    expected, _ = expected_of(labels[key], id_by_name)
                    found = {s.id for s in reading.skills if s.status == "detected"}
                    picked = select(cache[(min_words, key)], threshold, per_sentence, limit=10_000)
                    extra = {s.skill_id for s in picked} - found
                    union = found | extra
                    tp += len(union & set(expected))
                    fp += len(union - set(expected))
                    fn += len(set(expected) - union)
                    added += len(extra)
                    added_tp += len(extra & set(expected))
                m = prf(tp, fp, fn)
                rows.append(
                    {
                        "min_words": min_words,
                        "per_sentence": per_sentence,
                        "threshold": threshold,
                        **{k: m[k] for k in ("precision", "recall", "f1", "tp", "fp", "fn")},
                        "added": added,
                        "added_correct": added_tp,
                        "added_precision": round(added_tp / added, 4) if added else None,
                    }
                )
    return rows


def best_of(rows: list[dict]) -> dict:
    return max(rows, key=lambda r: (r["f1"], r["threshold"], -r["added"]))


def main() -> None:
    rows = grid(semantic_index())
    best = best_of(rows)
    # The rule baseline on the same set, for reference: no suggestions at all.
    base_row = min(rows, key=lambda r: r["added"])
    out = {"chosen": best, "rules_only_reference": base_row, "grid": rows}
    path = DEV / "results"
    path.mkdir(exist_ok=True)
    (path / "semantic_tuning.json").write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    print("Rules only (dev):", {k: base_row[k] for k in ("precision", "recall", "f1")})
    print("Chosen:", best)
    print("\nBest F1 per min_words / per_sentence:")
    for mw in MIN_WORDS:
        for ps in PER_SENTENCE:
            sub = [r for r in rows if r["min_words"] == mw and r["per_sentence"] == ps]
            top = max(sub, key=lambda r: (r["f1"], r["threshold"]))
            print(
                f"  min_words={mw} per_sentence={ps}: threshold {top['threshold']} "
                f"F1 {top['f1']} P {top['precision']} R {top['recall']} "
                f"added {top['added']} (correct {top['added_correct']})"
            )


if __name__ == "__main__":
    main()
