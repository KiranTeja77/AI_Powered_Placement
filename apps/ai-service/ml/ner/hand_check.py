"""Draw 100 random weak-labelled spans (seed 42) with context, for a manual label-noise check.

    uv run --group ml python -m ml.ner.hand_check draw     # prints them, numbered
    uv run --group ml python -m ml.ner.hand_check save     # writes the redacted sample

`draw` reads the git-ignored training data. `save` writes ml/ner/results/hand_check.json: the 100
spans with the verdicts from ml/ner/results/hand_check_verdicts.json and a few words of context
each side. The text was already cleaned of e-mail, phone numbers, long digit strings, addresses
and person names; on top of that every digit becomes "#" and every word the pre-trained spaCy NER
(en_core_web_sm) tags as a person, place or facility is replaced by a placeholder. Organisation
names are left, because skill lists trigger that tag constantly and masking them hides the check.
"""

import json
import random
import re
import sys
from pathlib import Path

import spacy
from spacy.tokens import DocBin

HERE = Path(__file__).parent
CONTEXT = 8
SAMPLE = 100
KEPT = 5
SEED = 42


def spans() -> list[tuple[str, str, str]]:
    nlp = spacy.blank("en")
    docs = list(DocBin().from_disk(HERE / "data" / "train.spacy").get_docs(nlp.vocab))
    found = []
    for doc in docs:
        for ent in doc.ents:
            left = " ".join(t.text for t in doc[max(0, ent.start - CONTEXT) : ent.start])
            right = " ".join(t.text for t in doc[ent.end : ent.end + CONTEXT])
            found.append((left, ent.text, right))
    return found


def draw() -> list[tuple[str, str, str]]:
    return random.Random(SEED).sample(spans(), SAMPLE)


def main() -> None:
    sample = draw()
    if sys.argv[1] == "draw":
        for i, (left, mid, right) in enumerate(sample, 1):
            print(f"{i:3d}. {left} [[{mid}]] {right}")
        return
    verdicts = json.loads((HERE / "results" / "hand_check_verdicts.json").read_text())
    nlp = spacy.load(
        "en_core_web_sm", exclude=["tagger", "parser", "attribute_ruler", "lemmatizer"]
    )
    out = []
    for i, (left, mid, right) in enumerate(sample, 1):
        words = [*left.split()[-KEPT:], *mid.split(), *right.split()[:KEPT]]
        offset = len(left.split()[-KEPT:])
        doc = nlp(" ".join(w.capitalize() for w in words))
        masked = list(words)
        for ent in doc.ents:
            if ent.label_ in {"GPE", "LOC", "PERSON", "FAC"}:
                for k in range(ent.start, ent.end):
                    if not offset <= k < offset + len(mid.split()):
                        masked[k] = f"<{ent.label_.lower()}>"
        masked = [re.sub(r"\d", "#", w) for w in masked]
        n = len(mid.split())
        out.append(
            {
                "left": " ".join(masked[:offset]),
                "span": " ".join(masked[offset : offset + n]),
                "right": " ".join(masked[offset + n :]),
                **verdicts[str(i)],
            }
        )
    correct = sum(1 for o in out if o["verdict"] == "correct")
    summary = {"checked": len(out), "correct": correct, "label_precision": correct / len(out)}
    (HERE / "results" / "hand_check.json").write_text(
        json.dumps({"summary": summary, "spans": out}, indent=1) + "\n", encoding="utf-8"
    )
    print(summary)


if __name__ == "__main__":
    main()
