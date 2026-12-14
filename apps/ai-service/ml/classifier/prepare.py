"""Download ResumeAtlas, remove personal strings, remove duplicates and split it 70/15/15.

    uv run --group ml python -m ml.classifier.prepare

Dataset: ahmedheakl/resume-atlas (MIT), pinned revision below. 13,389 OCR'd resumes, 43 categories.
The resumes are real people's documents, so the split files go in ml/classifier/data/, which is
git-ignored; only counts and row numbers are committed (ml/classifier/results/).

Which resumes land in train, validation and test is decided on the legacy cleaning below, exactly
as in the first version of this script, so the test split holds the same resumes after the privacy
clean-up. Only the TEXT changes: it then goes through `clean_text` (links, e-mail and site
fragments, phone numbers, 5+ digit tokens, addresses) and a name-removal pass (`privacy.py`).
"""

import json
import re
from pathlib import Path

import pandas as pd
from huggingface_hub import hf_hub_download
from sklearn.model_selection import train_test_split

from app.pipeline.category import clean_text
from ml.classifier import privacy

REPO = "ahmedheakl/resume-atlas"
REVISION = "3f80ca910fa9964890afb7845c09e239d07b9b1d"
SEED = 42
MIN_WORDS = 50
NEAR_DUPLICATE_TOKENS = 100  # two resumes with the same first 100 tokens are the same document

HERE = Path(__file__).parent
DATA = HERE / "data"
RESULTS = HERE / "results"

_LEGACY_LINK = re.compile(r"(https?://\S+|www\.\S+|\S+@\S+\.\S+)")
_LEGACY_PUNCTUATION = re.compile(r"[^\w\s]")


def legacy_clean(text: str) -> str:
    """The first version of the cleaning. Used ONLY to decide which resumes are kept and where."""
    lowered = _LEGACY_LINK.sub(" ", text.lower())
    return " ".join(_LEGACY_PUNCTUATION.sub("", lowered).split())


def main() -> None:
    path = hf_hub_download(REPO, "train.csv", repo_type="dataset", revision=REVISION)
    raw = pd.read_csv(path)
    raw.columns = ["label", "text"]
    raw["row"] = raw.index
    steps = {"downloaded": len(raw), "classes": int(raw.label.nunique())}

    df = raw.assign(legacy=raw.text.astype(str).map(legacy_clean))
    df = df[df.legacy.str.split().str.len() >= MIN_WORDS]
    steps["after_dropping_under_50_words"] = len(df)
    key = df.legacy.str.split().str[:NEAR_DUPLICATE_TOKENS].str.join(" ")
    df = df.assign(key=key)
    conflicting = df.groupby("key").label.nunique()
    ambiguous = set(conflicting[conflicting > 1].index)
    steps["ambiguous_documents_dropped"] = int(df.key.isin(ambiguous).sum())
    df = df[~df.key.isin(ambiguous)].drop_duplicates("key").reset_index(drop=True)
    steps["after_removing_duplicates"] = len(df)

    train, rest = train_test_split(df, test_size=0.30, stratify=df.label, random_state=SEED)
    val, test = train_test_split(rest, test_size=0.50, stratify=rest.label, random_state=SEED)
    parts = {"train": train, "val": val, "test": test}

    # The same resumes as the first version? Compare with the files it wrote, if they are there.
    same_as_before = {}
    for name, part in parts.items():
        old = DATA / f"{name}.csv"
        if old.exists():
            same_as_before[name] = pd.read_csv(old).label.tolist() == part.label.tolist()
    print("same resumes in each split as the first version:", same_as_before or "no earlier files")

    # Privacy clean-up of the text, on every split together (names are found corpus-wide).
    everything = pd.concat([part.assign(split=n) for n, part in parts.items()])
    sanitized = [clean_text(t) for t in everything.text.astype(str)]
    total, person = privacy.person_counts(sanitized)
    protected = privacy.protected_words()
    names = privacy.name_blacklist(total, person, protected)
    from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS

    from_lists = privacy.listed_names(sanitized, protected, names, set(ENGLISH_STOP_WORDS))
    steps["name_tokens_from_ner"] = len(names)
    steps["name_tokens_from_name_lists_only"] = len(from_lists - names)
    names = names | from_lists
    everything["text"] = [privacy.strip_names(t, names) for t in sanitized]
    before = sum(len(t.split()) for t in everything.legacy)
    after = sum(len(t.split()) for t in everything.text)
    steps["words_before_privacy_cleaning"] = before
    steps["words_after_privacy_cleaning"] = after
    steps["name_tokens_removed_everywhere"] = len(names)

    DATA.mkdir(exist_ok=True)
    for name in parts:
        part = everything[everything.split == name][["label", "text", "row"]]
        part.to_csv(DATA / f"{name}.csv", index=False)
    (DATA / "removed_names.txt").write_text("\n".join(sorted(names)) + "\n", encoding="utf-8")

    sizes = {n: int((everything.split == n).sum()) for n in parts}
    out = {
        "dataset": REPO,
        "revision": REVISION,
        "licence": "MIT",
        "seed": SEED,
        "steps": steps,
        "split": sizes,
        "same_resumes_as_first_version": same_as_before,
        "classes": sorted(df.label.unique().tolist()),
        "class_counts_total": df.label.value_counts().to_dict(),
        "class_counts_by_split": {n: p.label.value_counts().to_dict() for n, p in parts.items()},
        "words_per_resume": {
            "median": int(everything.text.str.split().str.len().median()),
            "p95": int(everything.text.str.split().str.len().quantile(0.95)),
        },
    }
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / "dataset.json").write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    (RESULTS / "split_rows.json").write_text(
        json.dumps({n: sorted(int(r) for r in p.row) for n, p in parts.items()}) + "\n",
        encoding="utf-8",
    )
    print(json.dumps({k: out[k] for k in ("steps", "split", "words_per_resume")}, indent=2))


if __name__ == "__main__":
    main()
