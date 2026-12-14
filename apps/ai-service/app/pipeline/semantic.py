"""Optional semantic layer: find skills by meaning, with a pre-trained sentence embedding model.

The rule engine stays the base. This layer only adds things next to it:

- skills the rules did not find, suggested because a sentence of the resume means roughly the same
  thing (never scored until the student confirms them, like today's "possible" skills);
- a role fit score (resume against the role summary) shown beside the rule readiness;
- for a job description match, an overall similarity and the best matching resume sentence for each
  requirement.

The model is a fixed pre-trained network, loaded once at startup from a local folder. It is not
trained or fine-tuned here. Nothing in this file logs or stores the resume text.
"""

import os
import re
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from app.config import (
    SEMANTIC_MAX_SUGGESTIONS,
    SEMANTIC_MIN_WORDS,
    SEMANTIC_MODEL_DIR,
    SEMANTIC_PER_SENTENCE,
    SEMANTIC_THRESHOLD,
    torch_threads,
)
from app.pipeline.normalize import normalize
from app.pipeline.segment import segment_sections
from app.schemas import (
    JdMatchResponse,
    RoleCatalogue,
    RoleReadiness,
    Section,
    SemanticSentence,
    SemanticSuggestion,
    Taxonomy,
)

# Turns texts into an array of unit-length vectors, one row per text.
Encoder = Callable[[Sequence[str]], np.ndarray]

# Sections whose sentences describe what the student did. Skills lists are read by the rules.
EVIDENCE_SECTIONS = ("projects", "experience", "summary")

_BULLET = re.compile(r"^\s*(?:[-*•▪◦‣–—>]|\d{1,2}[.)])\s+")
_SENTENCES = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9])")
_MIN_WORDS = 3
_MIN_CHARS = 15
_MAX_ALIASES_IN_TEXT = 8
# Below this the candidate list is not even kept; the threshold chosen on the dev set is far above.
CANDIDATE_FLOOR = 0.25


@dataclass(frozen=True)
class Unit:
    """One sentence or bullet of the resume, with its position: text[start:end] == sentence."""

    sentence: str
    start: int
    end: int
    section: str


def split_units(
    text: str,
    sections: Sequence[Section],
    names: Sequence[str] | None = None,
    min_words: int = _MIN_WORDS,
) -> list[Unit]:
    """Split the chosen sections into sentences. None means every section except the header."""
    units: list[Unit] = []
    for section in sections:
        if section.name == "header" or (names is not None and section.name not in names):
            continue
        heading = (section.heading or "").strip()
        position = section.start
        for line in text[section.start : section.end].split("\n"):
            line_start = position
            position += len(line) + 1
            stripped = line.strip()
            if not stripped or (heading and stripped == heading):
                continue
            offset = line_start + (len(line) - len(line.lstrip()))
            bullet = _BULLET.match(line.lstrip())
            if bullet:
                offset += bullet.end()
                stripped = line.lstrip()[bullet.end() :].strip()
            start = offset
            for part in _SENTENCES.split(stripped):
                found = text.find(part, start)
                if found < 0:
                    continue
                start = found + len(part)
                if len(part) >= _MIN_CHARS and len(part.split()) >= min_words:
                    units.append(Unit(part, found, found + len(part), section.name))
    return units


def skill_text(name: str, description: str, aliases: Sequence[str]) -> str:
    """What a skill is embedded as: its name, its aliases and its one-line description."""
    also = f" Also called: {', '.join(aliases[:_MAX_ALIASES_IN_TEXT])}." if aliases else ""
    return f"{name}. {description}{also}".strip()


@dataclass(frozen=True)
class SemanticIndex:
    """The embedded taxonomy and role summaries, plus the encoder that embeds a resume."""

    encode: Encoder
    skill_ids: tuple[str, ...]
    skills: np.ndarray
    skill_info: dict[str, tuple[str, str]]  # id -> (name, category)
    role_ids: tuple[str, ...]
    roles: np.ndarray
    threshold: float = SEMANTIC_THRESHOLD
    # Shorter sentences are ignored when looking for skills: short lines are mostly titles.
    min_words: int = SEMANTIC_MIN_WORDS


def build_index(
    encode: Encoder,
    taxonomy: Taxonomy,
    catalogue: RoleCatalogue,
    threshold: float = SEMANTIC_THRESHOLD,
) -> SemanticIndex:
    skills = taxonomy.skills
    return SemanticIndex(
        encode=encode,
        skill_ids=tuple(s.id for s in skills),
        skills=encode([skill_text(s.name, s.description, s.aliases) for s in skills]),
        skill_info={s.id: (s.name, s.category) for s in skills},
        role_ids=tuple(r.id for r in catalogue.roles),
        roles=encode([f"{r.name}. {r.summary}" for r in catalogue.roles]),
        threshold=threshold,
    )


def load_encoder(model_dir: Path | None = None) -> Encoder:
    """Load the pinned model from a local folder. Never reaches the network."""
    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")
    model_dir = model_dir or SEMANTIC_MODEL_DIR
    if not model_dir.is_dir():
        raise FileNotFoundError(
            "Semantic model folder not found. Run scripts/fetch_semantic_model.py "
            "(the Docker build does this)."
        )
    import torch
    from sentence_transformers import SentenceTransformer

    threads = torch_threads()
    if threads is not None:
        torch.set_num_threads(threads)  # the same value OMP_NUM_THREADS gives the C++ runtime

    model = SentenceTransformer(str(model_dir), device="cpu")

    def encode(texts: Sequence[str]) -> np.ndarray:
        vectors = model.encode(
            list(texts),
            batch_size=64,
            normalize_embeddings=True,
            convert_to_numpy=True,
            show_progress_bar=False,
        )
        return np.asarray(vectors, dtype=np.float32)

    return encode


# The index the service uses. None until startup loads it, and always None when the flag is off.
_active: SemanticIndex | None = None


def active_index() -> SemanticIndex | None:
    return _active


def set_active_index(index: SemanticIndex | None) -> None:
    global _active
    _active = index


def candidates(
    index: SemanticIndex,
    text: str,
    sections: Sequence[Section],
    known_ids: set[str],
    floor: float = CANDIDATE_FLOOR,
) -> list[SemanticSuggestion]:
    """Best matching sentence for every skill the rules did not find, at or above the floor."""
    units = split_units(text, sections, EVIDENCE_SECTIONS, index.min_words)
    if not units:
        return []
    similarity = index.encode([u.sentence for u in units]) @ index.skills.T
    found: list[SemanticSuggestion] = []
    for j, skill_id in enumerate(index.skill_ids):
        if skill_id in known_ids:
            continue
        i = int(np.argmax(similarity[:, j]))
        score = float(similarity[i, j])
        if score < floor:
            continue
        unit = units[i]
        name, category = index.skill_info[skill_id]
        found.append(
            SemanticSuggestion(
                skill_id=skill_id,
                name=name,
                category=category,
                similarity=round(score, 4),
                grade="applied" if unit.section in ("projects", "experience") else "listed",
                section=unit.section,  # type: ignore[arg-type]
                sentence=unit.sentence,
                start=unit.start,
                end=unit.end,
            )
        )
    found.sort(key=lambda s: -s.similarity)
    return found


def select(
    found: Sequence[SemanticSuggestion],
    threshold: float,
    per_sentence: int = SEMANTIC_PER_SENTENCE,
    limit: int = SEMANTIC_MAX_SUGGESTIONS,
) -> list[SemanticSuggestion]:
    """Keep suggestions at or above the threshold, a few per sentence, strongest first."""
    chosen: list[SemanticSuggestion] = []
    used: dict[int, int] = {}
    for suggestion in found:  # already sorted by similarity, highest first
        if suggestion.similarity < threshold:
            break
        if used.get(suggestion.start, 0) >= per_sentence:
            continue
        used[suggestion.start] = used.get(suggestion.start, 0) + 1
        chosen.append(suggestion)
        if len(chosen) == limit:
            break
    return chosen


def suggest(
    index: SemanticIndex, text: str, sections: Sequence[Section], known_ids: set[str]
) -> list[SemanticSuggestion]:
    return select(candidates(index, text, sections, known_ids), index.threshold)


def _mean_vector(vectors: np.ndarray) -> np.ndarray:
    mean = vectors.mean(axis=0)
    norm = float(np.linalg.norm(mean))
    return mean / norm if norm else mean


def resume_vector(
    index: SemanticIndex, text: str, sections: Sequence[Section]
) -> np.ndarray | None:
    units = split_units(text, sections)
    return _mean_vector(index.encode([u.sentence for u in units])) if units else None


def role_fit(index: SemanticIndex, text: str, sections: Sequence[Section]) -> dict[str, float]:
    """Cosine between the whole resume and each role's summary, by role id."""
    vector = resume_vector(index, text, sections)
    if vector is None:
        return {}
    return {
        role_id: round(float(vector @ index.roles[k]), 4)
        for k, role_id in enumerate(index.role_ids)
    }


def with_role_fit(
    roles: Sequence[RoleReadiness], index: SemanticIndex, text: str, sections: Sequence[Section]
) -> list[RoleReadiness]:
    fit = role_fit(index, text, sections)
    return [r.model_copy(update={"semantic_fit": fit.get(r.role_id)}) for r in roles]


def add_jd_semantics(
    result: JdMatchResponse, index: SemanticIndex, jd_text: str, resume_text: str
) -> JdMatchResponse:
    """Add the overall resume-to-job similarity and each requirement's best resume sentence."""
    clean = normalize(resume_text)
    sections = segment_sections(clean)
    resume_units = split_units(clean, sections)
    jd_clean = normalize(jd_text)
    jd_units = split_units(jd_clean, segment_sections(jd_clean))
    if not resume_units:
        return result
    resume_vectors = index.encode([u.sentence for u in resume_units])
    overall = None
    if jd_units:
        jd_vectors = index.encode([u.sentence for u in jd_units])
        overall = round(float(_mean_vector(resume_vectors) @ _mean_vector(jd_vectors)), 4)
    sentences = sorted({r.sentence for r in result.requirements if r.sentence})
    best: dict[str, SemanticSentence] = {}
    if sentences:
        similarity = index.encode(sentences) @ resume_vectors.T
        for row, sentence in enumerate(sentences):
            i = int(np.argmax(similarity[row]))
            unit = resume_units[i]
            best[sentence] = SemanticSentence(
                sentence=unit.sentence,
                start=unit.start,
                end=unit.end,
                similarity=round(float(similarity[row, i]), 4),
            )
    requirements = [
        r.model_copy(update={"semantic_best": best.get(r.sentence)}) for r in result.requirements
    ]
    return result.model_copy(update={"requirements": requirements, "semantic_similarity": overall})
