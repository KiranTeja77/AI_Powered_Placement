"""Train the skill NER pipeline on the weak labels and save the curves.

    uv run --group ml python -m ml.ner.train

Runs `spacy train` with the committed config (seed 42), keeps the console log, parses the
evaluation rows into ml/ner/results/training_curve.json and a PNG, and copies the best pipeline to
models/ner/model-best. The dev split is a sample of the ResumeAtlas validation resumes; the held-out
evaluation set (ml/eval) is not used here.
"""

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent
SERVICE = HERE.parent.parent
OUT = HERE / "data" / "trained"
LOG = HERE / "data" / "train.log"
MODEL = SERVICE / "models" / "ner" / "model-best"
RESULTS = HERE / "results"
IMAGES = SERVICE.parent.parent / "docs" / "images"
# E    #       LOSS TOK2VEC  LOSS NER  ENTS_F  ENTS_P  ENTS_R  SCORE
ROW = re.compile(
    r"^\s*(\d+)\s+(\d+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*$"
)


def parse(log: str) -> list[dict]:
    rows = []
    for line in log.splitlines():
        match = ROW.match(line)
        if match:
            epoch, step, l_tok, l_ner, f, p, r, _ = match.groups()
            rows.append(
                {
                    "epoch": int(epoch),
                    "step": int(step),
                    "loss_tok2vec": float(l_tok),
                    "loss_ner": float(l_ner),
                    "dev_f1": float(f),
                    "dev_precision": float(p),
                    "dev_recall": float(r),
                }
            )
    return rows


def plot(rows: list[dict]) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    steps = [r["step"] for r in rows]
    fig, (left, right) = plt.subplots(1, 2, figsize=(10, 3.6))
    left.plot(steps, [r["loss_ner"] for r in rows], color="#1E63C9")
    left.set_title("Training loss (NER)")
    left.set_xlabel("step")
    right.plot(steps, [r["dev_f1"] for r in rows], color="#1E63C9", label="F1")
    right.plot(steps, [r["dev_precision"] for r in rows], color="#E8901C", label="precision")
    right.plot(steps, [r["dev_recall"] for r in rows], color="#1F9E8F", label="recall")
    right.set_title("Dev split (weak labels), scores 0 to 100")
    right.set_xlabel("step")
    right.legend()
    for ax in (left, right):
        ax.grid(axis="y", color="#DDE4EE")
        for side in ("top", "right"):
            ax.spines[side].set_visible(False)
    fig.tight_layout()
    IMAGES.mkdir(exist_ok=True)
    fig.savefig(IMAGES / "phase4_training_curve.png", dpi=140)


def prune_strings(model: Path) -> None:
    """Empty the saved string table and the local paths in the saved config.

    spaCy writes every string it saw in training into vocab/strings.json (77,000 here, including
    fragments of e-mail addresses). The model does not need them: it embeds hashes of each word,
    computed again at run time. Hits on the 40 held-out resumes are identical without them.
    """
    (model / "vocab" / "strings.json").write_text('["SKILL"]\n', encoding="utf-8")
    # The saved config also records where the training files were on this machine.
    config = model / "config.cfg"
    text = re.sub(
        r'^(train|dev) = ".*?(train|dev)\.spacy"$',
        r'\1 = "ml/ner/data/\2.spacy"',
        config.read_text(encoding="utf-8"),
        flags=re.M,
    )
    config.write_text(text, encoding="utf-8")


def main() -> None:
    data = HERE / "data"
    command = [
        sys.executable,
        "-m",
        "spacy",
        "train",
        str(HERE / "config.cfg"),
        "--output",
        str(OUT),
        "--paths.train",
        str(data / "train.spacy"),
        "--paths.dev",
        str(data / "dev.spacy"),
    ]
    with LOG.open("w", encoding="utf-8") as log:
        subprocess.run(command, check=True, stdout=log, stderr=subprocess.STDOUT)
    rows = parse(LOG.read_text(encoding="utf-8"))
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / "training_curve.json").write_text(
        json.dumps(rows, indent=1) + "\n", encoding="utf-8"
    )
    plot(rows)
    if MODEL.exists():
        shutil.rmtree(MODEL)
    MODEL.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(OUT / "model-best", MODEL)
    prune_strings(MODEL)
    best = max(rows, key=lambda r: r["dev_f1"]) if rows else None
    print("evaluations:", len(rows), "best:", best)


if __name__ == "__main__":
    main()
