"""Pick the best candidate on VALIDATION macro F1, score it on the TEST split once, and save it.

    uv run --group ml python -m ml.classifier.final

Reads the validation results written by `train.py`. This is the only script that reads the test
split, and it refuses to run a second time (results/test_report.json is the record) so the test
numbers cannot be re-rolled. Pass --force only to rebuild the saved model without new numbers.

Writes: the serving bundle (models/classifier/classifier.joblib), the confusion matrix
(docs/images/phase3_confusion_matrix.png) and results/*.json.
"""

import json
import sys
from datetime import date
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.frozen import FrozenEstimator
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score

from app.pipeline.category import CategoryModel
from ml.classifier.prepare import REPO, REVISION, SEED

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
DATA = HERE / "data"
RESULTS = HERE / "results"
MODEL_DIR = ROOT / "models" / "classifier"
IMAGE = ROOT.parents[1] / "docs" / "images" / "phase3_confusion_matrix.png"


def pick() -> dict:
    """The best (model, C) by macro F1 on the validation split."""
    rows = []
    for family in ("tfidf", "embedding"):
        path = RESULTS / f"validation_{family}.json"
        if not path.exists():
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        for name in ("tfidf_logreg", "tfidf_svm", "embedding_logreg"):
            if name in data:
                rows.append({"model": name, **data[name]["best"]})
    winner = max(rows, key=lambda r: r["macro_f1"])
    (RESULTS / "selection.json").write_text(
        json.dumps({"candidates": rows, "winner": winner}, indent=2) + "\n", encoding="utf-8"
    )
    return winner


def expected_calibration_error(
    confidence: np.ndarray, correct: np.ndarray, bins: int = 10
) -> float:
    edges = np.linspace(0, 1, bins + 1)
    error = 0.0
    for lo, hi in zip(edges[:-1], edges[1:], strict=True):
        mask = (confidence > lo) & (confidence <= hi)
        if mask.any():
            error += mask.mean() * abs(correct[mask].mean() - confidence[mask].mean())
    return float(error)


def plot_confusion(labels: list[str], matrix: np.ndarray) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    shares = matrix / matrix.sum(axis=1, keepdims=True).clip(min=1)
    fig, ax = plt.subplots(figsize=(13, 11))
    image = ax.imshow(shares, cmap="Blues", vmin=0, vmax=1)
    ax.set_xticks(range(len(labels)), labels, rotation=90, fontsize=7)
    ax.set_yticks(range(len(labels)), labels, fontsize=7)
    ax.set_xlabel("Predicted category")
    ax.set_ylabel("True category")
    ax.set_title("Test split: share of each true category predicted as each category")
    fig.colorbar(image, ax=ax, fraction=0.03, label="share of the true category")
    fig.tight_layout()
    IMAGE.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(IMAGE, dpi=130)
    plt.close(fig)


def main() -> None:
    report_path = RESULTS / "test_report.json"
    if report_path.exists() and "--force" not in sys.argv:
        raise SystemExit("The test split was already scored (results/test_report.json). Not again.")
    winner = pick()
    print("Winner on validation:", winner)
    if winner["model"] == "embedding_logreg":
        raise SystemExit("The embedding model won on validation: its serving path is not built.")

    train, val, test = (pd.read_csv(DATA / f"{n}.csv") for n in ("train", "val", "test"))
    vectorizer = joblib.load(DATA / "candidates" / "tfidf_vectorizer.joblib")
    base = joblib.load(DATA / "candidates" / f"{winner['model']}_C{winner['C']}.joblib")
    x_val, x_test = vectorizer.transform(val.text), vectorizer.transform(test.text)

    if winner["model"] == "tfidf_svm":
        # A linear SVM has no probabilities: fit sigmoid calibration on VALIDATION (never test).
        scorer = CalibratedClassifierCV(FrozenEstimator(base), method="sigmoid").fit(
            x_val, val.label
        )
    else:
        scorer = base
    labels = [str(c) for c in scorer.classes_]
    assert labels == [str(c) for c in base.classes_]

    # ---- the one test-set evaluation
    probabilities = scorer.predict_proba(x_test)
    predicted = np.array(labels)[probabilities.argmax(axis=1)]
    truth = test.label.to_numpy()
    top3 = np.argsort(probabilities, axis=1)[:, -3:]
    in_top3 = [t in {labels[i] for i in row} for t, row in zip(truth, top3, strict=True)]
    confidence = probabilities.max(axis=1)
    correct = (predicted == truth).astype(float)
    metrics = {
        "accuracy": round(float(accuracy_score(truth, predicted)), 4),
        "macro_f1": round(float(f1_score(truth, predicted, average="macro")), 4),
        "weighted_f1": round(float(f1_score(truth, predicted, average="weighted")), 4),
        "top3_accuracy": round(float(np.mean(in_top3)), 4),
        "mean_confidence": round(float(confidence.mean()), 4),
        "expected_calibration_error": round(expected_calibration_error(confidence, correct), 4),
    }
    per_class = classification_report(
        truth, predicted, labels=labels, output_dict=True, zero_division=0
    )
    matrix = confusion_matrix(truth, predicted, labels=labels)
    plot_confusion(labels, matrix)
    off = matrix.copy()
    np.fill_diagonal(off, 0)
    confusions = [
        {"true": labels[i], "predicted": labels[j], "count": int(off[i, j])}
        for i, j in zip(
            *np.unravel_index(np.argsort(off, axis=None)[::-1][:12], off.shape), strict=True
        )
    ]
    report = {
        "model": winner["model"],
        "C": winner["C"],
        "validation": {k: winner[k] for k in ("accuracy", "macro_f1", "weighted_f1")},
        "test": metrics,
        "test_size": len(test),
        "per_class": {c: {k: round(v, 4) for k, v in per_class[c].items()} for c in labels},
        "top_confusions": confusions,
        "calibrated_on": "validation split" if winner["model"] == "tfidf_svm" else None,
    }
    report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    # ---- the serving bundle
    meta = {
        "name": {
            "tfidf_svm": "TF-IDF + linear SVM",
            "tfidf_logreg": "TF-IDF + logistic regression",
        }[winner["model"]],
        "dataset": REPO,
        "dataset_revision": REVISION,
        "seed": SEED,
        "C": winner["C"],
        "trained": date.today().isoformat(),
        "validation": report["validation"],
        "test": metrics,
    }
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(
        {
            "vectorizer": vectorizer,
            "base": base,
            "scorer": scorer,
            "labels": labels,
            "kind": winner["model"],
            "meta": meta,
        },
        MODEL_DIR / "classifier.joblib",
        compress=3,
    )
    size_mb = (MODEL_DIR / "classifier.joblib").stat().st_size / 1e6
    print(json.dumps({"test": metrics, "model_file_mb": round(size_mb, 1)}, indent=2))

    # ---- explanations on a few test resumes, through the same code the service uses
    model = CategoryModel(vectorizer, base, scorer, tuple(labels), winner["model"], meta)
    rng = np.random.default_rng(SEED)
    samples = []
    for i in rng.choice(len(test), size=6, replace=False):
        guess = model.predict(test.text.iloc[i])
        if guess:
            samples.append(
                {
                    "true": test.label.iloc[i],
                    "top": [(c.label, c.probability) for c in guess.categories],
                    "words": [w.word for w in guess.top_words],
                }
            )
    (RESULTS / "explanation_samples.json").write_text(
        json.dumps(samples, indent=2) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    main()
