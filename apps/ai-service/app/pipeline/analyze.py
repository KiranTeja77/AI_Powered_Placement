"""Runs the whole pipeline. Every stage is a pure function, so this is just the wiring.

    normalize -> segment sections -> extract fields -> find skills -> grade evidence
              -> compare with roles (+ readiness score) -> suggestions

Nothing here logs, stores or sends the resume anywhere; the text lives only for this call.
"""

from collections.abc import Sequence
from dataclasses import dataclass

from app.config import ENGINE_VERSION, semantic_enabled, semantic_similarity_enabled
from app.data import load_category_roles, load_data
from app.pipeline import ner as ner_layer
from app.pipeline.category import CategoryModel, active_model
from app.pipeline.compare import best_fit, compare_roles, with_category_match
from app.pipeline.evidence import grade_evidence
from app.pipeline.fields import extract_fields
from app.pipeline.ner import NerModel
from app.pipeline.normalize import normalize
from app.pipeline.quality import assess_quality
from app.pipeline.segment import segment_sections
from app.pipeline.semantic import SemanticIndex, active_index, suggest, with_role_fit
from app.pipeline.skills import SkillMatcher, default_matcher, find_mentions
from app.pipeline.suggestions import build_suggestions
from app.schemas import (
    AnalyzeResponse,
    CompareResponse,
    DetectedSkill,
    Fields,
    RoleCatalogue,
    Section,
    SkillStrength,
    Taxonomy,
)


def scoring_inputs(skills: Sequence[DetectedSkill]) -> tuple[dict[str, float], frozenset[str]]:
    """Strength per counted skill, and the ids of possible matches (shown but not scored)."""
    strengths = {s.id: s.strength for s in skills if s.counts_toward_score}
    possible = frozenset(s.id for s in skills if not s.counts_toward_score)
    return strengths, possible


@dataclass(frozen=True)
class Reading:
    """What the first four stages found in a resume."""

    text: str  # normalised: the same length as the submitted text
    sections: list[Section]
    fields: Fields
    skills: list[DetectedSkill]


def read_resume(text: str, taxonomy: Taxonomy, matcher: SkillMatcher | None = None) -> Reading:
    """Normalize, find sections and fields, find skills and grade their evidence."""
    clean = normalize(text)  # same length as `text`, so every position is valid in the original
    sections = segment_sections(clean)
    fields = extract_fields(clean, sections)
    mentions = find_mentions(clean, sections, matcher or default_matcher())
    return Reading(clean, sections, fields, grade_evidence(clean, sections, mentions, taxonomy))


def analyze(
    text: str,
    target_roles: list[str],
    taxonomy: Taxonomy | None = None,
    catalogue: RoleCatalogue | None = None,
    matcher: SkillMatcher | None = None,
    semantic: SemanticIndex | None = None,
    classifier: CategoryModel | None = None,
    ner: NerModel | None = None,
) -> AnalyzeResponse:
    if taxonomy is None or catalogue is None:
        taxonomy, catalogue = load_data()
    matcher = matcher or default_matcher()

    reading = read_resume(text, taxonomy, matcher)

    strengths, possible = scoring_inputs(reading.skills)
    roles = compare_roles(strengths, possible, catalogue, taxonomy, target_roles)
    ranked = best_fit(strengths, possible, catalogue, taxonomy)
    suggestions = build_suggestions(
        reading.text, reading.sections, reading.fields, reading.skills, roles, bool(target_roles)
    )

    # The optional semantic layer. With both flags off there is no index and nothing below runs. An
    # index passed in explicitly (tests, the evaluation scripts) turns on both parts.
    index = semantic or active_index()
    semantic_suggestions = []
    if index is not None:
        if semantic is not None or semantic_enabled():
            known = {s.id for s in reading.skills}
            semantic_suggestions = suggest(index, reading.text, reading.sections, known)
        if semantic is not None or semantic_similarity_enabled():
            roles = with_role_fit(roles, index, reading.text, reading.sections)

    # The trained skill NER model: suggestions to confirm, and phrases for the team to review.
    ner_model = ner or ner_layer.active_model()
    ner_suggestions: list = []
    skill_candidates: list = []
    if ner_model is not None:
        hits = ner_model.read(reading.text, reading.sections)
        known = {s.id for s in reading.skills}
        ner_suggestions = ner_layer.suggestions(hits, reading.text, taxonomy, known)
        skill_candidates = ner_layer.candidates(hits, reading.text)

    # The trained category classifier: a separate, read-only signal that touches no score.
    model = classifier or active_model()
    predicted_category = model.predict(reading.text) if model is not None else None
    ranked = with_category_match(ranked, predicted_category, load_category_roles())

    return AnalyzeResponse(
        engine_version=ENGINE_VERSION,
        taxonomy_version=taxonomy.version,
        text_length=len(text),
        sections=reading.sections,
        fields=reading.fields,
        skills=reading.skills,
        roles=roles,
        best_fit=ranked,
        suggestions=suggestions,
        quality=assess_quality(reading.text, reading.sections, reading.fields, reading.skills),
        semantic_suggestions=semantic_suggestions,
        ner_suggestions=ner_suggestions,
        skill_candidates=skill_candidates,
        predicted_category=predicted_category,
    )


def compare_skills(
    skills: list[SkillStrength],
    target_roles: list[str],
    taxonomy: Taxonomy | None = None,
    catalogue: RoleCatalogue | None = None,
) -> CompareResponse:
    """Recompute the gap from an edited skill list (a student confirmed or removed a skill)."""
    if taxonomy is None or catalogue is None:
        taxonomy, catalogue = load_data()
    known = {s.id for s in taxonomy.skills}
    strengths = {s.skill_id: s.strength for s in skills if s.skill_id in known}
    roles = compare_roles(strengths, frozenset(), catalogue, taxonomy, target_roles)
    return CompareResponse(
        engine_version=ENGINE_VERSION,
        taxonomy_version=taxonomy.version,
        roles=roles,
        best_fit=best_fit(strengths, frozenset(), catalogue, taxonomy),
    )
