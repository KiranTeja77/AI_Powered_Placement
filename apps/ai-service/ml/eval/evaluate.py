"""Score an engine configuration on the held-out evaluation set.

    uv run python -m ml.eval.evaluate --engine rules

Reads ml/eval/resumes/*.txt and ml/eval/labels.json, prints precision, recall and F1 overall and per
branch, writes ml/eval/results/<engine>.json, and never changes any engine. The set is for scoring
only: nothing may be tuned on it.
"""

import argparse
import json
import statistics
import time
from collections import defaultdict
from pathlib import Path

from app.data import load_data
from ml.eval.engines import ENGINES

HERE = Path(__file__).parent
# The dev set is for tuning thresholds only. Results that count are always on "eval".
SETS = {"eval": HERE, "dev": HERE.parent / "dev"}
BRANCHES = ["CSE/IT", "ECE", "EEE", "Mechanical", "Civil", "Non-technical"]


def prf(tp: int, fp: int, fn: int) -> dict[str, float]:
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
        "tp": tp,
        "fp": fp,
        "fn": fn,
    }


def load_labels(data: Path = HERE) -> dict[str, dict]:
    raw = json.loads((data / "labels.json").read_text(encoding="utf-8"))
    return raw["resumes"]


def expected_of(label: dict, id_by_name: dict[str, str]) -> tuple[dict[str, str], set[str]]:
    grades = {id_by_name[n]: "applied" for n in label["applied"]}
    grades.update({id_by_name[n]: "listed" for n in label["listed"]})
    return grades, {id_by_name[n] for n in label.get("indirect", [])}


def percentile(values: list[float], q: float) -> float:
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, round(q * (len(ordered) - 1)))]


def evaluate(engine_name: str, data: Path = HERE) -> dict:
    engine = ENGINES[engine_name]
    taxonomy, _ = load_data()
    id_by_name = {s.name: s.id for s in taxonomy.skills}
    name_by_id = {s.id: s.name for s in taxonomy.skills}
    labels = load_labels(data)

    engine((data / "resumes" / f"{next(iter(labels))}.txt").read_text(encoding="utf-8"))  # warm-up
    counts: dict[str, list[int]] = defaultdict(lambda: [0, 0, 0])
    explicit = [0, 0]  # found, total
    indirect = [0, 0]
    grade_ok = grade_total = 0
    latencies: list[float] = []
    per_resume: dict[str, dict] = {}

    for key, label in labels.items():
        text = (data / "resumes" / f"{key}.txt").read_text(encoding="utf-8")
        started = time.perf_counter()
        found = engine(text)
        latencies.append((time.perf_counter() - started) * 1000)
        expected, indirect_ids = expected_of(label, id_by_name)
        hit, extra, missed = (
            set(found) & set(expected),
            set(found) - set(expected),
            set(expected) - set(found),
        )
        for bucket in ("all", label["branch"]):
            counts[bucket][0] += len(hit)
            counts[bucket][1] += len(extra)
            counts[bucket][2] += len(missed)
        for skill in expected:
            bucket = indirect if skill in indirect_ids else explicit
            bucket[1] += 1
            bucket[0] += skill in found
        for skill in hit:
            grade_total += 1
            grade_ok += found[skill] == expected[skill]
        per_resume[key] = {
            "branch": label["branch"],
            "extra": sorted(name_by_id[s] for s in extra),
            "missed": sorted(name_by_id[s] for s in missed),
        }

    return {
        "engine": engine_name,
        "resumes": len(labels),
        "labelled_skills": sum(len(expected_of(v, id_by_name)[0]) for v in labels.values()),
        "overall": prf(*counts["all"]),
        "per_branch": {b: prf(*counts[b]) for b in BRANCHES},
        "recall_explicit": round(explicit[0] / explicit[1], 4),
        "recall_indirect": round(indirect[0] / indirect[1], 4),
        "n_explicit": explicit[1],
        "n_indirect": indirect[1],
        "grade_agreement": round(grade_ok / grade_total, 4) if grade_total else 0.0,
        "latency_ms": {
            "p50": round(statistics.median(latencies), 1),
            "p95": round(percentile(latencies, 0.95), 1),
        },
        "per_resume": per_resume,
    }


def render(result: dict) -> str:
    lines = [
        f"Engine: {result['engine']}  ({result['resumes']} resumes, "
        f"{result['labelled_skills']} labelled skills)",
        "",
    ]
    lines += [
        "| Group | Precision | Recall | F1 | TP | FP | FN |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    rows = [("Overall", result["overall"])] + list(result["per_branch"].items())
    for name, m in rows:
        lines.append(
            f"| {name} | {m['precision']:.3f} | {m['recall']:.3f} | {m['f1']:.3f} | "
            f"{m['tp']} | {m['fp']} | {m['fn']} |"
        )
    lines += [
        "",
        f"Recall on plainly named skills: {result['recall_explicit']:.3f} "
        f"(n={result['n_explicit']})",
        f"Recall on paraphrased or misspelled skills: {result['recall_indirect']:.3f} "
        f"(n={result['n_indirect']})",
        f"Applied/listed grade agreement on found skills: {result['grade_agreement']:.3f}",
        f"In-process latency per resume: p50 {result['latency_ms']['p50']} ms, "
        f"p95 {result['latency_ms']['p95']} ms",
    ]
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", choices=sorted(ENGINES), default="rules")
    parser.add_argument("--set", choices=sorted(SETS), default="eval", dest="which")
    args = parser.parse_args()
    data = SETS[args.which]
    result = evaluate(args.engine, data)
    out = data / "results"
    out.mkdir(exist_ok=True)
    (out / f"{args.engine}.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(render(result))


if __name__ == "__main__":
    main()
