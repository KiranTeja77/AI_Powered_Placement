"""Audit the saved classifier's vocabulary for personal strings.

    uv run --group ml python -m ml.classifier.audit_vocabulary

1. Pattern scan: e-mail, link, phone, 5+ digit, site-fragment and provider matches (must be zero).
2. NER scan: each vocabulary entry is shown to spaCy as "Contact: <Entry>" in title case; entries
   inside a PERSON span are listed for review (a screen, not a verdict: NER also flags skills).
3. A seeded random sample of 200 entries for reading by hand. The sample is written to
   results/vocabulary_sample_200.txt; what a person found in it is recorded in docs/ml-report.md.

Only the model's own vocabulary is read, never the dataset.
"""

import json
import random
import re
from pathlib import Path

import spacy

from app.config import CLASSIFIER_PATH
from app.pipeline.category import load_model

RESULTS = Path(__file__).parent / "results"
SEED = 42
PATTERNS = {
    "email": r"@",
    "link": r"\bwww|\bhttps?\w{3,}|\.com\b",
    "site fragment": r"[a-z0-9]{6,}(?:com|net|org|edu|gov)\b",
    "mail provider": r"\b(?:gmail|yahoo|hotmail|aol|icloud)",
    "profile link": r"(?:linkedin|github|twitter|facebook|instagram)com",
}


def main() -> None:
    vocabulary = sorted(load_model(CLASSIFIER_PATH).vectorizer.vocabulary_)
    hits = {k: [e for e in vocabulary if re.search(p, e)] for k, p in PATTERNS.items()}
    hits["word with 5+ digits"] = [
        e for e in vocabulary if any(sum(c.isdigit() for c in w) >= 5 for w in e.split())
    ]

    nlp = spacy.load(
        "en_core_web_sm", exclude=["tagger", "parser", "attribute_ruler", "lemmatizer"]
    )
    frames = [
        f"Contact: {' '.join(w.capitalize() for w in entry.split())}." for entry in vocabulary
    ]
    flagged = []
    for entry, doc in zip(vocabulary, nlp.pipe(frames, batch_size=256), strict=True):
        if any(e.label_ == "PERSON" and e.end_char > len("Contact: ") for e in doc.ents):
            flagged.append(entry)

    sample = random.Random(SEED).sample(vocabulary, 200)
    (RESULTS / "vocabulary_sample_200.txt").write_text("\n".join(sample) + "\n", encoding="utf-8")
    out = {
        "vocabulary_size": len(vocabulary),
        "pattern_hits": {k: len(v) for k, v in hits.items()},
        "ner_person_flagged": len(flagged),
        "ner_person_flagged_first_100": flagged[:100],
    }
    (RESULTS / "vocabulary_audit.json").write_text(
        json.dumps(out, indent=2) + "\n", encoding="utf-8"
    )
    print(
        json.dumps({k: out[k] for k in ("vocabulary_size", "pattern_hits", "ner_person_flagged")})
    )


if __name__ == "__main__":
    main()
