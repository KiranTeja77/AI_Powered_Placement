"""Skill NER: a small spaCy model trained on weak labels (Phase 4).

What it is. A spaCy `tok2vec + ner` pipeline trained on public resume text (ResumeAtlas) whose
labels came from the rule engine's own skill dictionary ("weak supervision"). It learns what the
words around a skill look like, so it can mark a skill-shaped phrase the dictionary does not list.

What it never does. It adds nothing to any score. Everything it finds that the rules did not is an
AI suggestion with its sentence and confidence that counts only after the student confirms it, or a
"new skill candidate" (a phrase that is not in the taxonomy at all) for the team to review.

The text view. The model was trained on lowercase text with punctuation deleted, so a resume is
shown to it in the same view: words split on spaces and list separators, lowercased, punctuation
deleted ("Node.js," becomes "nodejs"). Each word keeps its position in the original text, so every
finding points at the exact characters it came from.
"""

import re
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from rapidfuzz import fuzz, process

from app.pipeline.category import personal_token
from app.pipeline.segment import section_at
from app.schemas import NerSuggestion, Section, SkillCandidate, Taxonomy

_PUNCTUATION = re.compile(r"[^\w\s]")
_CHUNK = re.compile(r"[^\s,;|()\[\]•·:]+")
_LINK = re.compile(r"https?://\S+|www\.\S+|\S+@\S+\.\S+")
_ALNUM = re.compile(r"\w")

WINDOW = 100  # words per piece shown to the model
BEAM_WIDTH = 8
# Tuned on ml/dev only (docs/ml-report.md, section 4). Never tune these on ml/eval.
MIN_CONFIDENCE = 0.5
FUZZY_THRESHOLD = 92.0
MAX_CANDIDATES = 15
MAX_SUGGESTIONS = 25
_SENTENCE_CHARS = 300
_APPLIED = ("projects", "experience")


@dataclass(frozen=True)
class Word:
    """One word of the view, with the characters of the original text it came from."""

    text: str
    start: int
    end: int


def normalize_words(phrase: str) -> list[str]:
    """A skill name or alias in the model's view: "Node.js" -> ["nodejs"], "C++" -> ["c"]."""
    words = (_PUNCTUATION.sub("", w) for w in phrase.lower().split())
    return [w for w in words if w]


def view(text: str) -> list[Word]:
    words: list[Word] = []
    # Links and e-mail addresses are blanked out, same length, so positions stay valid.
    blanked = _LINK.sub(lambda m: " " * len(m.group()), text)
    for chunk in _CHUNK.finditer(blanked):
        raw = text[chunk.start() : chunk.end()]
        inner = [m.start() for m in _ALNUM.finditer(raw)]
        if not inner:
            continue
        normal = _PUNCTUATION.sub("", raw.lower())
        if not normal or personal_token(normal):
            continue
        start = chunk.start() + inner[0]
        end = chunk.start() + inner[-1] + 1
        words.append(Word(normal, start, end))
    return words


@dataclass(frozen=True)
class Hit:
    """One entity the model marked, mapped to the taxonomy when possible."""

    text: str  # as written in the resume
    start: int
    end: int
    confidence: float
    skill_id: str | None
    via: str  # "exact", "fuzzy" or "none"
    section: str


@dataclass
class NerModel:
    nlp: Any
    taxonomy: Taxonomy
    by_phrase: dict[str, str] = field(default_factory=dict)  # normalized name or alias -> skill id
    fuzzy_choices: list[str] = field(default_factory=list)
    min_confidence: float = MIN_CONFIDENCE
    fuzzy_threshold: float = FUZZY_THRESHOLD

    def __post_init__(self) -> None:
        for skill in self.taxonomy.skills:
            for phrase in (skill.name, *skill.aliases):
                key = " ".join(normalize_words(phrase))
                if key:
                    self.by_phrase.setdefault(key, skill.id)
        self.fuzzy_choices = [k for k in self.by_phrase if len(k) >= 5]

    def map_phrase(self, phrase: str) -> tuple[str | None, str]:
        if phrase in self.by_phrase:
            return self.by_phrase[phrase], "exact"
        if len(phrase) >= 5 and self.fuzzy_choices:
            match = process.extractOne(
                phrase, self.fuzzy_choices, scorer=fuzz.ratio, score_cutoff=self.fuzzy_threshold
            )
            if match is not None:
                return self.by_phrase[match[0]], "fuzzy"
        return None, "none"

    def entities(self, words: Sequence[Word]) -> list[tuple[int, int, float]]:
        """(first word, last word + 1, confidence) for every entity at or above the floor."""
        from spacy.tokens import Doc

        found: list[tuple[int, int, float]] = []
        ner = self.nlp.get_pipe("ner")
        tok2vec = self.nlp.get_pipe("tok2vec")
        for offset in range(0, len(words), WINDOW):
            piece = words[offset : offset + WINDOW]
            doc = Doc(self.nlp.vocab, words=[w.text for w in piece])
            doc = tok2vec(doc)
            beams = ner.beam_parse([doc], beam_width=BEAM_WIDTH, beam_density=0.0001)
            scores: dict[tuple[int, int], float] = defaultdict(float)
            for score, ents in ner.moves.get_beam_parses(beams[0]):
                for start, end, _label in ents:
                    scores[(start, end)] += float(score)
            found.extend(
                (offset + s, offset + e, round(min(c, 1.0), 4))
                for (s, e), c in scores.items()
                if c >= self.min_confidence
            )
        return sorted(found)

    def read(self, text: str, sections: Sequence[Section]) -> list[Hit]:
        words = view(text)
        hits: list[Hit] = []
        for first, last, confidence in self.entities(words):
            phrase = " ".join(w.text for w in words[first:last])
            skill_id, via = self.map_phrase(phrase)
            start, end = words[first].start, words[last - 1].end
            hits.append(
                Hit(
                    text[start:end],
                    start,
                    end,
                    confidence,
                    skill_id,
                    via,
                    section_at(list(sections), start),
                )
            )
        return hits


def sentence_around(text: str, start: int, end: int) -> tuple[str, int, int]:
    """The line of the resume holding a span, shortened to about 300 characters around it."""
    line_start = text.rfind("\n", 0, start) + 1
    line_end = text.find("\n", end)
    line_end = len(text) if line_end == -1 else line_end
    low = max(line_start, start - _SENTENCE_CHARS // 2)
    high = min(line_end, end + _SENTENCE_CHARS // 2)
    chunk = text[low:high]
    lead = len(chunk) - len(chunk.lstrip())
    chunk = chunk.strip()
    return chunk, low + lead, low + lead + len(chunk)


def suggestions(
    hits: Sequence[Hit], text: str, taxonomy: Taxonomy, known_ids: set[str]
) -> list[NerSuggestion]:
    """Taxonomy skills the model found and the rules did not, strongest first."""
    info = {s.id: s for s in taxonomy.skills}
    best: dict[str, Hit] = {}
    for hit in hits:
        if hit.skill_id is None or hit.skill_id in known_ids:
            continue
        if hit.skill_id not in best or hit.confidence > best[hit.skill_id].confidence:
            best[hit.skill_id] = hit
    found: list[NerSuggestion] = []
    for skill_id, hit in best.items():
        sentence, start, end = sentence_around(text, hit.start, hit.end)
        found.append(
            NerSuggestion(
                skill_id=skill_id,
                name=info[skill_id].name,
                category=info[skill_id].category,
                confidence=hit.confidence,
                grade="applied" if hit.section in _APPLIED else "listed",
                section=hit.section,  # type: ignore[arg-type]
                mention=hit.text,
                mention_start=hit.start,
                mention_end=hit.end,
                sentence=sentence,
                start=start,
                end=end,
                via=hit.via,  # type: ignore[arg-type]
            )
        )
    found.sort(key=lambda s: -s.confidence)
    return found[:MAX_SUGGESTIONS]


def candidates(hits: Sequence[Hit], text: str) -> list[SkillCandidate]:
    """Phrases the model marked that match nothing in the taxonomy: for the team to review."""
    grouped: dict[str, list[Hit]] = defaultdict(list)
    for hit in hits:
        if hit.skill_id is None:
            grouped[hit.text.lower()].append(hit)
    found: list[SkillCandidate] = []
    for group in grouped.values():
        top = max(group, key=lambda h: h.confidence)
        sentence, start, end = sentence_around(text, top.start, top.end)
        found.append(
            SkillCandidate(
                text=top.text,
                confidence=top.confidence,
                section=top.section,  # type: ignore[arg-type]
                sentence=sentence,
                start=start,
                end=end,
                count=len(group),
            )
        )
    found.sort(key=lambda c: -c.confidence)
    return found[:MAX_CANDIDATES]


# --------------------------------------------------------------------------- loading
# Loaded once at startup when ML_NER_ENABLED is on, never per request.

_active: NerModel | None = None


def load_model(path: Path, taxonomy: Taxonomy) -> NerModel:
    import spacy

    return NerModel(spacy.load(path), taxonomy)


def active_model() -> NerModel | None:
    return _active


def set_active_model(model: NerModel | None) -> None:
    global _active
    _active = model
