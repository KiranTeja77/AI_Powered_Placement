"""Pydantic models: the data files, the pipeline's intermediate results and the HTTP contract."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.config import MAX_JD_CHARS, MAX_TEXT_CHARS, MIN_TEXT_CHARS

SectionName = Literal[
    "header",
    "summary",
    "skills",
    "projects",
    "experience",
    "education",
    "certifications",
    "achievements",
    "activities",
    "interests",
    "languages",
    "publications",
    "other",
]
Importance = Literal["core", "important", "bonus"]
Grade = Literal["applied", "listed"]
SkillStatus = Literal["detected", "possible"]
GapStatus = Literal["matched", "partial", "missing", "possible"]
Priority = Literal["high", "medium", "low"]


class Frozen(BaseModel):
    model_config = ConfigDict(frozen=True)


# --------------------------------------------------------------------------- data files


class TaxonomySkill(Frozen):
    id: str
    name: str
    category: str
    # One line saying what a person does with the skill. Used only by the optional semantic layer.
    description: str = ""
    aliases: list[str] = []
    # Matched only with this exact capitalisation (e.g. "React", so the verb "react" is ignored).
    exact_case: list[str] = []
    # Exact capitalisation AND a list-like context (e.g. "C", "Go", "R").
    context_required: list[str] = []


class Taxonomy(Frozen):
    version: str
    skills: list[TaxonomySkill]


class RoleSkill(Frozen):
    skill: str
    importance: Importance


RoleGroup = Literal["technical", "non_technical"]


class RoleDefinition(Frozen):
    id: str
    name: str
    group: RoleGroup = "technical"
    branches: list[str]
    summary: str
    skills: list[RoleSkill]


class RoleCatalogue(Frozen):
    version: str
    importance_weights: dict[Importance, int]
    roles: list[RoleDefinition]


# --------------------------------------------------------------------------- pipeline results


class Section(Frozen):
    name: SectionName
    heading: str | None
    start: int
    end: int


class Span(Frozen):
    """A piece of the resume with its position. text == resume[start:end]."""

    start: int
    end: int
    text: str


class Link(Frozen):
    kind: Literal["linkedin", "github", "other"]
    start: int
    end: int
    text: str


class EducationEntry(Frozen):
    degree: str
    start: int
    end: int
    line: str


class Cgpa(Frozen):
    kind: Literal["cgpa", "percentage"]
    value: float
    scale: float
    start: int
    end: int
    text: str


class Fields(Frozen):
    emails: list[Span]
    phones: list[Span]
    links: list[Link]
    education: list[EducationEntry]
    cgpa: Cgpa | None
    project_titles: list[Span]


class Evidence(Frozen):
    """One place a skill was found. resume[start:end] == matched_text."""

    start: int
    end: int
    matched_text: str
    section: SectionName
    snippet: str
    snippet_start: int


class DetectedSkill(Frozen):
    id: str
    name: str
    category: str
    status: SkillStatus
    grade: Grade
    strength: float
    # False for "possible" matches: they are shown for confirmation but never scored.
    counts_toward_score: bool
    mention_count: int
    evidence: list[Evidence]
    # For "possible" matches only: how similar the text was to the skill name (0-100).
    similarity: float | None = None


class ImportanceBreakdown(Frozen):
    importance: Importance
    weight: int
    matched: int
    partial: int
    possible: int
    missing: int
    earned: float
    maximum: float


class GapItem(Frozen):
    skill_id: str
    name: str
    importance: Importance
    weight: int
    status: GapStatus
    strength: float
    points: float


class RoleReadiness(Frozen):
    role_id: str
    name: str
    score: float
    earned: float
    maximum: float
    by_importance: list[ImportanceBreakdown]
    items: list[GapItem]
    # Cosine similarity (0 to 1) between the resume's sentences and this role's summary. Only set
    # when the semantic layer is on. It sits beside the readiness score and never replaces it.
    semantic_fit: float | None = None


class BestFitSkill(Frozen):
    skill_id: str
    name: str
    status: GapStatus


class BestFitRole(Frozen):
    """One of the roles the resume fits best, out of the whole catalogue.

    Ranked by the same readiness score as every other role, so it adds a view and no new number.
    """

    role_id: str
    name: str
    group: RoleGroup
    score: float
    matched_core: list[BestFitSkill] = Field(
        description="Core skills of the role that the resume shows (applied or listed)."
    )
    core_total: int
    main_missing: BestFitSkill | None = Field(
        description="The most important skill of the role the resume does not show, if any."
    )
    category_match: str | None = Field(
        default=None,
        description="The classifier's category that points to this role, when one of its top three "
        "does. Supporting evidence only; it changes no score.",
    )


class Suggestion(Frozen):
    id: str
    kind: Literal["skill_gap", "evidence", "confirm", "structure", "contact", "impact"]
    priority: Priority
    message: str
    reason: str
    skills: list[str] = []


QualityGroup = Literal["structure", "impact", "evidence", "contact"]
Severity = Literal["high", "medium", "low"]


class QualityCheck(Frozen):
    """One thing checked in the resume. A failed check has a severity and, where it points at a
    place in the text, the character range resume[start:end] it refers to."""

    id: str
    group: QualityGroup
    passed: bool
    severity: Severity
    message: str
    start: int | None = None
    end: int | None = None


class QualityScore(Frozen):
    group: QualityGroup
    label: str
    score: float  # 0-100
    weight: float  # share of the overall score, 0-1


class Quality(Frozen):
    score: float  # 0-100, the weighted sum of the four group scores
    scores: list[QualityScore]
    checks: list[QualityCheck]


# --------------------------------------------------------------------------- HTTP contract


class SemanticSuggestion(Frozen):
    """A skill the rules did not find, suggested because a sentence means roughly the same thing.

    It is a suggestion only: it counts toward no score until the student confirms it. The evidence
    is the sentence, with its position in the resume: text[start:end] == sentence.
    """

    skill_id: str
    name: str
    category: str
    similarity: float  # cosine, 0 to 1
    grade: Grade  # applied when the sentence is in a project or experience section, else listed
    section: SectionName
    sentence: str
    start: int
    end: int
    source: Literal["semantic"] = "semantic"


class NerSuggestion(Frozen):
    """A taxonomy skill the trained NER model marked and the rules did not find.

    It is a suggestion only: it counts toward no score until the student confirms it. `mention` is
    the words the model marked (resume[mention_start:mention_end] == mention); `sentence` is the
    line around it (resume[start:end] == sentence). `via` says how the mention was matched to the
    skill: "exact" (same words as a name or alias) or "fuzzy" (a close spelling).
    """

    skill_id: str
    name: str
    category: str
    confidence: float  # 0 to 1: the share of the model's candidate readings that agree
    grade: Grade
    section: SectionName
    mention: str
    mention_start: int
    mention_end: int
    sentence: str
    start: int
    end: int
    via: Literal["exact", "fuzzy"]
    source: Literal["ner"] = "ner"


class SkillCandidate(Frozen):
    """A skill-shaped phrase the NER model marked that is not in the taxonomy at all.

    For the team to review and, if right, add to the taxonomy. It is never scored automatically.
    """

    text: str
    confidence: float
    section: SectionName
    sentence: str
    start: int
    end: int
    count: int  # how many times the phrase was marked in this resume


class AnalyzeRequest(BaseModel):
    text: str
    target_roles: list[str] = Field(default_factory=list, max_length=30)

    @field_validator("text")
    @classmethod
    def check_length(cls, value: str) -> str:
        if len(value.strip()) < MIN_TEXT_CHARS:
            raise ValueError(f"Resume text must be at least {MIN_TEXT_CHARS} characters")
        if len(value) > MAX_TEXT_CHARS:
            raise ValueError(f"Resume text must be at most {MAX_TEXT_CHARS} characters")
        return value


class CategoryScore(BaseModel):
    label: str
    probability: float = Field(ge=0.0, le=1.0)


class CategoryWord(BaseModel):
    """A word of the resume and how strongly it pushed toward the predicted category."""

    word: str
    weight: float


class PredictedCategory(BaseModel):
    """The trained classifier's guess at the resume's field, with the words behind it.

    Trained on public resume data whose labels do not map one-to-one to our roles, so it is shown
    as a rough signal. It never changes a skill, a score or a readiness figure.
    """

    categories: list[CategoryScore] = Field(description="The top three, most likely first.")
    top_words: list[CategoryWord]
    note: str
    model: str


class AnalyzeResponse(BaseModel):
    engine_version: str
    taxonomy_version: str
    text_length: int
    sections: list[Section]
    fields: Fields
    skills: list[DetectedSkill]
    roles: list[RoleReadiness]
    best_fit: list[BestFitRole] = Field(
        default_factory=list,
        description="The three roles of the whole catalogue the resume fits best, whatever roles "
        "were chosen. Empty when the resume shows no skill of any role.",
    )
    suggestions: list[Suggestion]
    quality: Quality
    # Empty unless the semantic layer is on (ML_SEMANTIC_ENABLED).
    semantic_suggestions: list[SemanticSuggestion] = []
    # Empty unless the NER layer is on (ML_NER_ENABLED).
    ner_suggestions: list[NerSuggestion] = []
    skill_candidates: list[SkillCandidate] = []
    predicted_category: PredictedCategory | None = Field(
        default=None,
        description="The trained classifier's guess at the resume's field. Only when "
        "ML_CLASSIFIER_ENABLED is on and the text is long enough. Never affects scores.",
    )


class SkillStrength(BaseModel):
    skill_id: str
    strength: float = Field(ge=0.0, le=1.0)


class CompareRequest(BaseModel):
    """Recompute the skill gap from a (possibly edited) list of skills, without the resume text."""

    skills: list[SkillStrength] = Field(max_length=1000)
    target_roles: list[str] = Field(default_factory=list, max_length=30)


class CompareResponse(BaseModel):
    engine_version: str
    taxonomy_version: str
    roles: list[RoleReadiness]
    best_fit: list[BestFitRole] = Field(default_factory=list)


class EffectiveSkill(Frozen):
    """A skill that counts toward the scores after the student's edits, and where it came from."""

    id: str
    name: str
    category: str
    strength: float
    grade: Grade
    source: Literal["detected", "confirmed", "added"]


class ReviseRequest(AnalyzeRequest):
    """The resume text and the student's edits, always relative to the analyzer's own answer.

    confirmed: possible matches the student confirmed. removed: skills that were found and that
    the student removed. added: skills from the taxonomy added by hand (counted as listed).
    """

    confirmed_skill_ids: list[str] = Field(default_factory=list, max_length=200)
    removed_skill_ids: list[str] = Field(default_factory=list, max_length=500)
    added_skill_ids: list[str] = Field(default_factory=list, max_length=200)


class ReviseResponse(BaseModel):
    engine_version: str
    taxonomy_version: str
    skills: list[EffectiveSkill]
    roles: list[RoleReadiness]
    suggestions: list[Suggestion]
    best_fit: list[BestFitRole] = Field(default_factory=list)


# --------------------------------------------------------------------------- job description match

JdLevel = Literal["must", "nice"]
JdStatus = Literal["matched", "partial", "missing"]


class SemanticSentence(Frozen):
    """A sentence of the resume and how similar it is to something else, with its position."""

    sentence: str
    start: int
    end: int
    similarity: float  # cosine, 0 to 1


class JdRequirement(Frozen):
    """A skill the job description asks for, how firmly, and the sentence it came from."""

    skill_id: str
    name: str
    category: str
    level: JdLevel
    status: JdStatus
    strength: float  # the resume's strength for this skill: 1 applied, 0.5 listed, 0 absent
    # Where the skill appears in the job description: jd[start:end] == matched_text.
    start: int
    end: int
    matched_text: str
    sentence: str
    sentence_start: int
    # The resume sentence most similar to the sentence above. Only set when the semantic layer is on
    # and the resume text was sent.
    semantic_best: SemanticSentence | None = None


class JdExtraSkill(Frozen):
    skill_id: str
    name: str


class JdMatchRequest(BaseModel):
    jd_text: str
    # The resume's skills after the student's edits, as for /compare.
    skills: list[SkillStrength] = Field(max_length=1000)
    # Optional. With it, and with the semantic layer on, the response also carries semantic scores.
    resume_text: str | None = Field(default=None, max_length=MAX_TEXT_CHARS)

    @field_validator("jd_text")
    @classmethod
    def check_length(cls, value: str) -> str:
        if len(value.strip()) < MIN_TEXT_CHARS:
            raise ValueError(f"Job description must be at least {MIN_TEXT_CHARS} characters")
        if len(value) > MAX_JD_CHARS:
            raise ValueError(f"Job description must be at most {MAX_JD_CHARS} characters")
        return value


class JdMatchResponse(BaseModel):
    engine_version: str
    taxonomy_version: str
    text_length: int
    match_percent: float  # 0-100
    earned: float
    maximum: float
    requirements: list[JdRequirement]
    extra: list[JdExtraSkill]
    # Cosine similarity (0 to 1) between the whole resume and the whole job description.
    semantic_similarity: float | None = None


# --------------------------------------------------------------------------- career advisor
# The advisor is shown the structured analysis, never the resume text. Everything it may cite is in
# the request, which is how the answer can be checked afterwards.

FitLevel = Literal["strong", "possible", "stretch"]
OUTSIDE_CATALOGUE = "outside_catalogue"
AdviceStatus = Literal["ok", "disabled", "unavailable", "rate_limited"]


class AdviceSnippet(BaseModel):
    """A sentence of the resume where a skill was found, and the section it was in."""

    text: str
    section: SectionName


class AdviceSkill(BaseModel):
    """One skill that counts for the student, with the sentences it was found in."""

    id: str
    name: str
    strength: float = Field(ge=0.0, le=1.0)
    grade: Grade
    snippets: list[AdviceSnippet] = Field(default_factory=list, max_length=5)


class AdviceRole(BaseModel):
    """A catalogue role and the rule engine's readiness for it."""

    role_id: str
    name: str
    score: float = Field(ge=0.0, le=100.0)


class RecommendRolesRequest(BaseModel):
    skills: list[AdviceSkill] = Field(max_length=200)
    sections: list[str] = Field(default_factory=list, max_length=20)
    best_fit: list[AdviceRole] = Field(default_factory=list, max_length=60)
    categories: list[CategoryScore] = Field(default_factory=list, max_length=5)


class ModelReason(BaseModel):
    """What the language model returns for one reason. Every field is checked in code."""

    text: str
    skill_ids: list[str]
    quote: str


class ModelRecommendation(BaseModel):
    title: str
    catalogue_role_id: str
    fit: FitLevel
    reasons: list[ModelReason]
    skills_to_build: list[str]


class ModelAdvice(BaseModel):
    """The shape the language model must answer in (sent to it as a JSON schema)."""

    recommendations: list[ModelRecommendation]


class AdviceReason(BaseModel):
    text: str
    skill_ids: list[str]
    quote: str | None = None


class SkillToBuild(BaseModel):
    name: str
    # The taxonomy id when the name is one of our skills, otherwise None.
    skill_id: str | None = None


class RoleRecommendation(BaseModel):
    title: str
    # A catalogue role id, or "outside_catalogue" (suggested by AI and not scored).
    catalogue_role_id: str
    fit: FitLevel
    # Set when the model's fit level was higher than the rule engine's readiness allows and the
    # code lowered it: the level the model asked for.
    downgraded_from: FitLevel | None = None
    reasons: list[AdviceReason]
    skills_to_build: list[SkillToBuild]


class RecommendRolesResponse(BaseModel):
    status: AdviceStatus
    recommendations: list[RoleRecommendation] = []
    # Recommendations the model produced that failed the checks and were removed.
    dropped: int = 0
    # Recommendations whose fit level was lowered to agree with the rule engine.
    downgraded: int = 0
    # Why recommendations were dropped, by rule (for evaluation; the page shows only the count).
    drop_reasons: dict[str, int] = {}
    provider: str | None = None
    model: str | None = None


# ------------------------------------------------------------------------------ roadmap notes
class NotesTask(BaseModel):
    """One task of a student's roadmap, with nothing that says who the student is."""

    id: str = Field(max_length=64)
    week: int = Field(ge=1, le=52)
    kind: str = Field(max_length=16)
    # The skill, practice problem or test the task is about, as the student sees it.
    title: str = Field(max_length=200)
    # Set for learn and project tasks; lets the checker know which catalogue skill the task covers.
    skill_id: str | None = Field(default=None, max_length=80)


class RoadmapNotesRequest(BaseModel):
    tasks: list[NotesTask] = Field(max_length=300)
    weekly_hours: int = Field(ge=1, le=60)


class ModelWeekTip(BaseModel):
    """What the model returns for one week. Every field is checked in code."""

    week: int
    tip: str
    task_ids: list[str]


class ModelNotes(BaseModel):
    summary: str
    summary_task_ids: list[str]
    tips: list[ModelWeekTip]


class WeekTip(BaseModel):
    week: int
    tip: str


class RoadmapNotesResponse(BaseModel):
    status: AdviceStatus
    summary: str | None = None
    week_tips: list[WeekTip] = []
    # Pieces of the model's answer that failed a check and were removed (the page shows the count).
    dropped: int = 0
    drop_reasons: dict[str, int] = {}
    provider: str | None = None
    model: str | None = None


# ------------------------------------------------------------------------------ file extraction
class ExtractedPage(BaseModel):
    page: int
    # text: the PDF's own text layer; ocr: a scanned page read with OCR; docx; image: a photo.
    method: Literal["text", "ocr", "docx", "image"]
    characters: int
    # Mean OCR confidence of the page, 0 to 100. None when the page was not read with OCR.
    confidence: float | None = None
    note: str | None = None


class LowConfidenceLine(BaseModel):
    page: int
    # A line exactly as it appears in the returned text, so a caller can find it again.
    text: str
    confidence: float


class ExtractResponse(BaseModel):
    text: str
    # What the file turned out to be, from its first bytes (not from its name).
    file_type: Literal["pdf", "docx", "png", "jpeg", "webp"]
    # One method for the whole file, or "mixed" when pages were read in different ways.
    method: Literal["text", "ocr", "docx", "image", "mixed"]
    page_count: int
    ocr_confidence: float | None = None
    pages: list[ExtractedPage]
    low_confidence_lines: list[LowConfidenceLine] = []
