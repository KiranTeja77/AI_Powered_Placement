"""Train the candidate classifiers on the training split and score them on the VALIDATION split.

    uv run --group ml python -m ml.classifier.train tfidf        # TF-IDF + LR, TF-IDF + linear SVM
    uv run --group ml python -m ml.classifier.train embedding    # MiniLM embeddings + LR

The test split is never read here. Hyper-parameters (one value of C per model) are chosen by
macro F1 on the validation split; `final.py` then picks the best model and scores it on the
test split once.
Fixed seeds throughout. Fitted candidates are saved in ml/classifier/data/candidates/ (git-ignored).
"""

import json
import sys
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.svm import LinearSVC

HERE = Path(__file__).parent
DATA = HERE / "data"
CANDIDATES = DATA / "candidates"
SEED = 42

TFIDF = {
    "stop_words": "english",
    "ngram_range": (1, 2),
    "min_df": 5,  # a word must appear in 5 resumes: keeps names and other rare strings out
    "max_df": 0.5,
    "sublinear_tf": True,
    "max_features": 60_000,
    "dtype": np.float32,
}
CHUNK_WORDS = 150  # MiniLM reads 256 word pieces, so a resume is embedded in chunks
MAX_CHUNKS = 4  # the first 600 words; the median resume has 389
GRIDS = {
    "tfidf_logreg": [3.0, 10.0, 30.0],
    "tfidf_svm": [0.1, 0.3, 1.0, 3.0, 10.0],  # 3 and 10 added after 1.0 was the best at the edge
    "embedding_logreg": [1.0, 10.0, 100.0],
}


def load(name: str) -> pd.DataFrame:
    return pd.read_csv(DATA / f"{name}.csv")


def scores(y_true, y_pred) -> dict[str, float]:
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "macro_f1": round(float(f1_score(y_true, y_pred, average="macro")), 4),
        "weighted_f1": round(float(f1_score(y_true, y_pred, average="weighted")), 4),
    }


def embed_resumes(texts: list[str]) -> np.ndarray:
    """Mean of the MiniLM vectors of up to four 150-word chunks, then normalised."""
    from app.pipeline.semantic import load_encoder

    encode = load_encoder()
    chunks: list[str] = []
    owner: list[int] = []
    for i, text in enumerate(texts):
        words = text.split()
        for start in range(0, min(len(words), CHUNK_WORDS * MAX_CHUNKS), CHUNK_WORDS):
            chunks.append(" ".join(words[start : start + CHUNK_WORDS]))
            owner.append(i)
    vectors = encode(chunks)
    out = np.zeros((len(texts), vectors.shape[1]), dtype=np.float32)
    np.add.at(out, np.array(owner), vectors)
    norms = np.linalg.norm(out, axis=1, keepdims=True)
    return out / np.where(norms == 0, 1, norms)


def run_tfidf(train, val, only: str | None = None) -> dict:
    started = time.perf_counter()
    vectorizer = TfidfVectorizer(**TFIDF)
    x_train = vectorizer.fit_transform(train.text)
    x_val = vectorizer.transform(val.text)
    out = {
        "vocabulary": len(vectorizer.vocabulary_),
        "fit_vectorizer_s": round(time.perf_counter() - started, 1),
    }
    joblib.dump(vectorizer, CANDIDATES / "tfidf_vectorizer.joblib")
    for name, make in (
        ("tfidf_logreg", lambda c: LogisticRegression(C=c, max_iter=300)),
        ("tfidf_svm", lambda c: LinearSVC(C=c, random_state=SEED)),
    ):
        if only and name != only:
            continue
        rows = []
        for c in GRIDS[name]:
            t = time.perf_counter()
            model = make(c).fit(x_train, train.label)
            row = {
                "C": c,
                **scores(val.label, model.predict(x_val)),
                "fit_s": round(time.perf_counter() - t, 1),
            }
            rows.append(row)
            print(name, row, flush=True)
            joblib.dump(model, CANDIDATES / f"{name}_C{c}.joblib")
        out[name] = {"grid": rows, "best": max(rows, key=lambda r: r["macro_f1"])}
    return out


def run_embedding(train, val, test) -> dict:
    import torch

    torch.set_num_threads(4)
    started = time.perf_counter()
    cache = DATA / "embeddings.npz"
    if cache.exists():
        z = np.load(cache)
        x_train, x_val = z["train"], z["val"]
    else:
        x_train = embed_resumes(train.text.tolist())
        x_val = embed_resumes(val.text.tolist())
        # Test vectors are computed now so the model loads once; no test label is used.
        np.savez(cache, train=x_train, val=x_val, test=embed_resumes(test.text.tolist()))
    out = {"embed_s": round(time.perf_counter() - started, 1), "dims": int(x_train.shape[1])}
    rows = []
    for c in GRIDS["embedding_logreg"]:
        t = time.perf_counter()
        model = LogisticRegression(C=c, max_iter=500).fit(x_train, train.label)
        row = {
            "C": c,
            **scores(val.label, model.predict(x_val)),
            "fit_s": round(time.perf_counter() - t, 1),
        }
        rows.append(row)
        print("embedding_logreg", row, flush=True)
        joblib.dump(model, CANDIDATES / f"embedding_logreg_C{c}.joblib")
    out["embedding_logreg"] = {"grid": rows, "best": max(rows, key=lambda r: r["macro_f1"])}
    return out


def main() -> None:
    family = sys.argv[1]
    CANDIDATES.mkdir(parents=True, exist_ok=True)
    train, val = load("train"), load("val")
    if family == "tfidf":
        result = run_tfidf(train, val, sys.argv[2] if len(sys.argv) > 2 else None)
    else:
        result = run_embedding(train, val, load("test"))
    path = HERE / "results" / f"validation_{family}.json"
    if path.exists():  # a partial re-run replaces only the models it trained
        result = {**json.loads(path.read_text(encoding="utf-8")), **result}
    path.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
