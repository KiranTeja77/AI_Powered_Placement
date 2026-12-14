"""List what the NER model marks that is not in the taxonomy (new skill candidates).

    uv run --group ml python -m ml.ner.candidates

Reads a sample of ResumeAtlas validation resumes (cleaned text, git-ignored), counts the phrases the
model marks that match no taxonomy name or alias even loosely, and writes the most frequent to
ml/ner/data/candidates_raw.json for a person to review. Nothing here is scored or added to the
taxonomy; ml/ner/results/skill_candidates.json holds only the reviewed list.
"""

import json
import warnings
from collections import Counter
from pathlib import Path

import pandas as pd

from app.config import NER_PATH
from app.data import load_data
from app.pipeline import ner

HERE = Path(__file__).parent
SAMPLE = 800
SEED = 42


def main() -> None:
    warnings.filterwarnings("ignore")
    taxonomy, _ = load_data()
    model = ner.load_model(NER_PATH, taxonomy)
    model.min_confidence = 0.5
    model.fuzzy_threshold = 100.0
    frame = pd.read_csv(HERE.parent / "classifier" / "data" / "val.csv").sample(
        SAMPLE, random_state=SEED
    )
    counts: Counter[str] = Counter()
    documents: Counter[str] = Counter()
    for text in frame.text.astype(str):
        seen = set()
        for hit in model.read(text, []):
            if hit.skill_id is None:
                counts[hit.text] += 1
                seen.add(hit.text)
        documents.update(seen)
    rows = [
        {"phrase": p, "mentions": c, "resumes": documents[p]} for p, c in counts.most_common(300)
    ]
    out = HERE / "data" / "candidates_raw.json"
    out.write_text(json.dumps({"resumes": SAMPLE, "phrases": rows}, indent=1), encoding="utf-8")
    print(len(counts), "distinct unmapped phrases;", sum(counts.values()), "mentions")
    print([r["phrase"] for r in rows[:80]])


if __name__ == "__main__":
    main()
