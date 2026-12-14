"""Build the NER training data from the cleaned ResumeAtlas text by weak supervision.

    uv run --group ml python -m ml.ner.weak_labels

Input: ml/classifier/data/{train,val}.csv, which `ml.classifier.prepare` already cleaned of links,
e-mail addresses, phone numbers, long digit strings, addresses and person names. Nothing is
re-downloaded, so the same privacy preprocessing applies and the test split is never touched.

Labels: every word sequence that matches a name or alias of a taxonomy skill is a SKILL entity.
Names the rule engine accepts only in some contexts (strict ones such as "react", "go", "r")
cannot be judged in lowercase text, so their words are marked *missing* (neither skill nor
not-skill) and the model learns nothing from them. Longest match wins. Everything else is "not a
skill", which is why the labels are weak: a skill missing from the taxonomy counts as not a skill.

Text is cut into windows of about 50 words without cutting a skill in two. All windows with a skill
are kept; windows without one are kept with probability 0.25 so the model still sees plenty of
negatives. Seed 42.

Output (git-ignored, derived from real resumes): ml/ner/data/{train,dev}.spacy. Committed: only
counts (ml/ner/results/weak_labels.json).
"""

import json
import random
from collections import Counter
from pathlib import Path

import pandas as pd
import spacy
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS
from spacy.matcher import PhraseMatcher
from spacy.tokens import Doc, DocBin, Span
from spacy.util import filter_spans

from app.data import load_data
from app.pipeline.ner import normalize_words

HERE = Path(__file__).parent
DATA = HERE / "data"
RESULTS = HERE / "results"
CLASSIFIER_DATA = HERE.parent / "classifier" / "data"
LABEL = "SKILL"
SEED = 42
WINDOW = 50
KEEP_EMPTY = 0.25
DEV_RESUMES = 600
MIN_CHARS = 3


class Labeller:
    def __init__(self) -> None:
        taxonomy, _ = load_data()
        self.nlp = spacy.blank("en")
        self.loose = PhraseMatcher(self.nlp.vocab, attr="ORTH")
        self.strict = PhraseMatcher(self.nlp.vocab, attr="ORTH")
        self.skill_of: dict[str, str] = {}
        seen: set[str] = set()
        for skill in taxonomy.skills:
            strict_phrases = set(skill.exact_case) | set(skill.context_required)
            for phrase in {skill.name, *skill.aliases}:
                words = normalize_words(phrase)
                key = " ".join(words)
                if len(key) < MIN_CHARS or (len(words) == 1 and words[0] in ENGLISH_STOP_WORDS):
                    continue
                matcher = self.strict if phrase in strict_phrases else self.loose
                if key in seen:
                    continue
                seen.add(key)
                matcher.add(key, [Doc(self.nlp.vocab, words=words)])
                if matcher is self.loose:
                    self.skill_of[key] = skill.id

    def label(self, words: list[str]) -> tuple[Doc, list[Span], list[Span]]:
        doc = Doc(self.nlp.vocab, words=words)
        spans = filter_spans(
            [Span(doc, s, e, label=LABEL) for _, s, e in self.loose(doc)]  # type: ignore[arg-type]
        )
        taken = {i for sp in spans for i in range(sp.start, sp.end)}
        unknown = [
            Span(doc, s, e)
            for _, s, e in self.strict(doc)  # type: ignore[arg-type]
            if not taken & set(range(s, e))
        ]
        return doc, spans, unknown


def windows(words: list[str], spans: list[Span]) -> list[tuple[int, int]]:
    """Cut points about WINDOW words apart that never fall inside a span."""
    inside = {i: sp.end for sp in spans for i in range(sp.start + 1, sp.end)}
    cuts, start = [], 0
    while start < len(words):
        end = min(start + WINDOW, len(words))
        while end in inside:
            end = inside[end]
        cuts.append((start, end))
        start = end
    return cuts


def build(frame: pd.DataFrame, labeller: Labeller, rng: random.Random) -> tuple[DocBin, Counter]:
    bin_ = DocBin(attrs=["ENT_IOB", "ENT_TYPE"])
    stats: Counter = Counter()
    for text in frame.text.astype(str):
        words = text.split()
        if not words:
            continue
        doc, spans, unknown = labeller.label(words)
        stats["resumes"] += 1
        stats["words"] += len(words)
        for start, end in windows(words, spans):
            ents = [s for s in spans if s.start >= start and s.end <= end]
            missing = [u for u in unknown if u.start >= start and u.end <= end]
            if not ents and rng.random() >= KEEP_EMPTY:
                continue
            piece = Doc(labeller.nlp.vocab, words=words[start:end])
            piece.set_ents(
                [Span(piece, s.start - start, s.end - start, label=LABEL) for s in ents],
                missing=[Span(piece, m.start - start, m.end - start) for m in missing],
            )
            bin_.add(piece)
            stats["windows"] += 1
            stats["windows_with_skill"] += bool(ents)
            stats["entities"] += len(ents)
            stats["missing_spans"] += len(missing)
            for sp in ents:
                stats[f"skill:{labeller.skill_of[' '.join(t.text for t in sp)]}"] += 1
    return bin_, stats


def main() -> None:
    rng = random.Random(SEED)
    labeller = Labeller()
    train = pd.read_csv(CLASSIFIER_DATA / "train.csv")
    dev = pd.read_csv(CLASSIFIER_DATA / "val.csv").sample(DEV_RESUMES, random_state=SEED)
    DATA.mkdir(exist_ok=True)
    report: dict = {"seed": SEED, "window_words": WINDOW, "keep_empty_windows": KEEP_EMPTY}
    for name, frame in (("train", train), ("dev", dev)):
        bin_, stats = build(frame, labeller, rng)
        bin_.to_disk(DATA / f"{name}.spacy")
        by_skill = {k[6:]: v for k, v in stats.items() if k.startswith("skill:")}
        top = Counter(by_skill).most_common(15)
        report[name] = {
            **{k: v for k, v in stats.items() if not k.startswith("skill:")},
            "distinct_skills_labelled": len(by_skill),
            "top_skills": top,
        }
        print(name, json.dumps(report[name], indent=1)[:900])
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / "weak_labels.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
