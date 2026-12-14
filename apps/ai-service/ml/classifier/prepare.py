"""Download ResumeAtlas, clean it, remove duplicates and split it 70/15/15.

    uv run --group ml python -m ml.classifier.prepare

Dataset: ahmedheakl/resume-atlas (MIT), pinned revision below. 13,389 OCR'd resumes, 43 categories.
The resumes are real people's documents, so the split files go in ml/classifier/data/, which is
git-ignored, and only counts are committed (ml/classifier/results/dataset.json).
"""

import json
from pathlib import Path

import pandas as pd
from huggingface_hub import hf_hub_download
from sklearn.model_selection import train_test_split

from app.pipeline.category import clean_text

REPO = "ahmedheakl/resume-atlas"
REVISION = "3f80ca910fa9964890afb7845c09e239d07b9b1d"
SEED = 42
MIN_WORDS = 50
NEAR_DUPLICATE_TOKENS = 100  # two resumes with the same first 100 tokens are the same document

HERE = Path(__file__).parent
DATA = HERE / "data"
RESULTS = HERE / "results"


def main() -> None:
    path = hf_hub_download(REPO, "train.csv", repo_type="dataset", revision=REVISION)
    raw = pd.read_csv(path)
    raw.columns = ["label", "text"]
    steps = {"downloaded": len(raw), "classes": int(raw.label.nunique())}

    df = raw.assign(text=raw.text.astype(str).map(clean_text))
    df = df[df.text.str.split().str.len() >= MIN_WORDS]
    steps["after_dropping_under_50_words"] = len(df)

    key = df.text.str.split().str[:NEAR_DUPLICATE_TOKENS].str.join(" ")
    df = df.assign(key=key)
    conflicting = df.groupby("key").label.nunique()
    ambiguous = set(conflicting[conflicting > 1].index)
    steps["ambiguous_documents_dropped"] = int(df.key.isin(ambiguous).sum())
    df = df[~df.key.isin(ambiguous)]
    df = df.drop_duplicates("key")
    steps["after_removing_duplicates"] = len(df)
    df = df.drop(columns="key").reset_index(drop=True)

    train, rest = train_test_split(df, test_size=0.30, stratify=df.label, random_state=SEED)
    val, test = train_test_split(rest, test_size=0.50, stratify=rest.label, random_state=SEED)

    DATA.mkdir(exist_ok=True)
    for name, part in (("train", train), ("val", val), ("test", test)):
        part.to_csv(DATA / f"{name}.csv", index=False)

    distribution = {
        name: part.label.value_counts().to_dict()
        for name, part in (("train", train), ("val", val), ("test", test))
    }
    out = {
        "dataset": REPO,
        "revision": REVISION,
        "licence": "MIT",
        "seed": SEED,
        "steps": steps,
        "split": {"train": len(train), "val": len(val), "test": len(test)},
        "classes": sorted(df.label.unique().tolist()),
        "class_counts_total": df.label.value_counts().to_dict(),
        "class_counts_by_split": distribution,
        "words_per_resume": {
            "median": int(df.text.str.split().str.len().median()),
            "p95": int(df.text.str.split().str.len().quantile(0.95)),
        },
    }
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / "dataset.json").write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: out[k] for k in ("steps", "split", "words_per_resume")}, indent=2))
    smallest = df.label.value_counts().tail(3).to_dict()
    print("smallest classes:", smallest, "| largest:", df.label.value_counts().head(2).to_dict())


if __name__ == "__main__":
    main()
