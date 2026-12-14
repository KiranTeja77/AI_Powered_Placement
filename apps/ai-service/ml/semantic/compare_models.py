"""Time-boxed experiment: does a stronger small embedding model make skill suggestions pay?

    uv run python -m ml.semantic.compare_models                 # all three
    uv run python -m ml.semantic.compare_models bge-small e5-small

Each model gets exactly the Phase 2 treatment: the same skill text, the same sentences, the same
grid. The setting is chosen on the DEVELOPMENT set (ml/dev) only, then scored once on the held-out
set (ml/eval), which is never used to choose anything. The threshold range is wider than in Phase 2
because these models give higher similarities in general.

Models are downloaded into models/hf/experiments/ (git-ignored) at the revision recorded below.
Nothing here is used by the service.
"""

import json
import sys
import time
from dataclasses import dataclass, replace
from pathlib import Path

import numpy as np

from app.data import load_data
from app.pipeline.analyze import read_resume
from app.pipeline.semantic import CANDIDATE_FLOOR, build_index, candidates, select
from ml.eval.engines import ENGINES
from ml.eval.evaluate import SETS, evaluate, expected_of, load_labels
from ml.semantic.tune import best_of, grid

ROOT = Path(__file__).resolve().parents[2]
HF = ROOT / "models" / "hf"
FILES = [
    "config.json",
    "config_sentence_transformers.json",
    "modules.json",
    "sentence_bert_config.json",
    "special_tokens_map.json",
    "tokenizer.json",
    "tokenizer_config.json",
    "vocab.txt",
    "model.safetensors",
    "1_Pooling/config.json",
]
THRESHOLDS = [round(0.25 + 0.025 * i, 3) for i in range(0, 29)]  # 0.25 .. 0.95
PRODUCT_LIMIT = 15


@dataclass(frozen=True)
class Spec:
    repo: str
    revision: str
    licence: str
    folder: Path
    prefix: str  # text the model card says to put before every input


SPECS = {
    "minilm": Spec(
        "sentence-transformers/all-MiniLM-L6-v2",
        "1110a243fdf4706b3f48f1d95db1a4f5529b4d41",
        "Apache-2.0",
        HF / "all-MiniLM-L6-v2",
        "",
    ),
    "bge-small": Spec(
        "BAAI/bge-small-en-v1.5",
        "5c38ec7c405ec4b44b94cc5a9bb96e735b38267a",
        "MIT",
        HF / "experiments" / "bge-small-en-v1.5",
        "",  # its retrieval instruction is for queries against passages, not symmetric use
    ),
    "e5-small": Spec(
        "intfloat/e5-small-v2",
        "ffb93f3bd4047442299a41ebb6fa998a38507c52",
        "MIT",
        HF / "experiments" / "e5-small-v2",
        "query: ",  # the model card asks for "query: " on both sides of a symmetric comparison
    ),
}


def fetch(spec: Spec) -> None:
    if (spec.folder / "model.safetensors").exists():
        return
    from huggingface_hub import snapshot_download

    snapshot_download(
        repo_id=spec.repo,
        revision=spec.revision,
        local_dir=spec.folder,
        allow_patterns=FILES,
    )


def make_encoder(spec: Spec):
    from sentence_transformers import SentenceTransformer

    model = SentenceTransformer(str(spec.folder), device="cpu")

    def encode(texts):
        vectors = model.encode(
            [spec.prefix + t for t in texts],
            batch_size=64,
            normalize_embeddings=True,
            convert_to_numpy=True,
            show_progress_bar=False,
        )
        return np.asarray(vectors, dtype=np.float32)

    return encode


def run(name: str) -> dict:
    spec = SPECS[name]
    started = time.perf_counter()
    fetch(spec)
    taxonomy, catalogue = load_data()
    build_started = time.perf_counter()
    encode = make_encoder(spec)
    index = build_index(encode, taxonomy, catalogue)
    build_seconds = round(time.perf_counter() - build_started, 1)

    # 1. Choose the setting on the development set only.
    rows = grid(index, THRESHOLDS)
    best = best_of(rows)
    reference = min(rows, key=lambda r: r["added"])
    chosen = replace(index, min_words=best["min_words"], threshold=best["threshold"])

    # 2. Score that one setting on the held-out set.
    id_by_name = {s.name: s.id for s in taxonomy.skills}
    labels = load_labels(SETS["eval"])
    added: list[dict] = []

    def engine(text: str) -> dict[str, str]:
        reading = read_resume(text, taxonomy)
        found = {s.id: s.grade for s in reading.skills if s.status == "detected"}
        known = {s.id for s in reading.skills}
        picked = select(
            candidates(chosen, reading.text, reading.sections, known, CANDIDATE_FLOOR),
            best["threshold"],
            best["per_sentence"],
            PRODUCT_LIMIT,
        )
        for s in picked:
            if s.skill_id not in found:
                found[s.skill_id] = s.grade
                added.append(
                    {
                        "skill": s.name,
                        "skill_id": s.skill_id,
                        "similarity": round(s.similarity, 4),
                        "sentence": s.sentence[:110],
                        "text_key": text[:40],
                    }
                )
        return found

    key = f"rules+semantic[{name}]"
    ENGINES[key] = engine
    # evaluate() warms up on the first resume; forget what that call added.
    result = evaluate(key, SETS["eval"])
    added.clear()
    keys = list(labels)
    for k in keys:  # one clean pass to collect the suggestions with their resume and correctness
        text = (SETS["eval"] / "resumes" / f"{k}.txt").read_text(encoding="utf-8")
        before = len(added)
        engine(text)
        expected, _ = expected_of(labels[k], id_by_name)
        for item in added[before:]:
            item["resume"] = k
            item["correct"] = item["skill_id"] in expected
            del item["text_key"]
    wrong = [a for a in added if not a["correct"]]
    right = [a for a in added if a["correct"]]

    return {
        "model": name,
        "repo": spec.repo,
        "revision": spec.revision,
        "licence": spec.licence,
        "prefix": spec.prefix,
        "index_build_seconds": build_seconds,
        "total_seconds": round(time.perf_counter() - started, 1),
        "dev": {"reference_rules_only": reference, "chosen": best},
        "eval": {
            "overall": result["overall"],
            "per_branch_f1": {b: m["f1"] for b, m in result["per_branch"].items()},
            "recall_plain": result["recall_explicit"],
            "recall_paraphrased": result["recall_indirect"],
            "latency_ms": result["latency_ms"],
            "suggestions": len(added),
            "correct": len(right),
            "wrong": len(wrong),
            "correct_items": right,
            "wrong_items": wrong,
        },
    }


def main() -> None:
    names = sys.argv[1:] or list(SPECS)
    out_dir = SETS["eval"] / "results"
    results = {}
    for name in names:
        print(f"== {name}", flush=True)
        results[name] = run(name)
        e = results[name]["eval"]
        print(
            f"   dev chosen {results[name]['dev']['chosen']['min_words']}w/"
            f"{results[name]['dev']['chosen']['per_sentence']}/"
            f"{results[name]['dev']['chosen']['threshold']}  "
            f"eval F1 {e['overall']['f1']} P {e['overall']['precision']} "
            f"R {e['overall']['recall']} "
            f"added {e['suggestions']} (correct {e['correct']})",
            flush=True,
        )
    (out_dir / "semantic_models.json").write_text(
        json.dumps(results, indent=2) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()
