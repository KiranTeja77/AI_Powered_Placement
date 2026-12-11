"""Match a job description against a resume's skills.

    normalize -> split into lines and sentences -> level of each line (must / nice) from its
    heading and wording -> find skills with the same matcher as the resume -> compare

The match percentage is sum(weight x strength) / sum(weight) x 100 over the skills the job asks
for, with must-haves worth 2 and nice-to-haves 1. A skill the resume shows in use has strength 1,
one only listed 0.5, one absent 0. Fixed rules, no language model, and nothing is reported that
the job description does not literally say.
"""

import re

from app.config import ENGINE_VERSION, JD_WEIGHTS
from app.data import load_data
from app.pipeline.normalize import normalize
from app.pipeline.skills import SkillMatcher, default_matcher, find_mentions
from app.schemas import (
    JdExtraSkill,
    JdLevel,
    JdMatchResponse,
    JdRequirement,
    JdStatus,
    Section,
    SkillStrength,
    Taxonomy,
)

# Headings that set the level for the lines under them.
_NICE_HEADINGS = (
    "nice to have",
    "nice to haves",
    "good to have",
    "preferred",
    "preferred qualifications",
    "preferred skills",
    "bonus",
    "bonus points",
    "desirable",
    "desired",
    "plus",
    "pluses",
    "additional skills",
    "extra credit",
)
_MUST_HEADINGS = (
    "requirements",
    "required",
    "required skills",
    "must have",
    "must haves",
    "minimum qualifications",
    "qualifications",
    "what you need",
    "what you will need",
    "what we are looking for",
    "what we re looking for",
    "skills",
    "key skills",
    "essential",
    "essential skills",
    "who you are",
    "you have",
)
# Headings whose lines are not asking for skills.
_SKIP_HEADINGS = (
    "about us",
    "about the company",
    "about the role",
    "company",
    "benefits",
    "perks",
    "what we offer",
    "why join us",
    "equal opportunity",
    "how to apply",
)
# Wording inside a line.
_NICE_WORDS = re.compile(
    r"\b(nice to have|good to have|a plus|is a plus|bonus|preferred|desirable|ideally|"
    r"an advantage|advantageous|would be great|familiarity with|exposure to)\b",
    re.IGNORECASE,
)
_MUST_WORDS = re.compile(
    r"\b(must|required|mandatory|essential|strong|proficien\w+|expert\w*|hands[- ]on)\b",
    re.IGNORECASE,
)
_MAX_HEADING_WORDS = 6


def _key(text: str) -> str:
    lowered = text.lower().replace("&", " and ")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z ]", " ", lowered)).strip()


def _heading_level(line: str) -> tuple[str, JdLevel | None] | None:
    """If the line is only a heading, ("skip" | "level", level). Else None."""
    stripped = line.strip().strip("-=_*#:•·►▪●○ ").strip()
    if not stripped or len(stripped) > 60 or len(stripped.split()) > _MAX_HEADING_WORDS:
        return None
    if stripped.endswith("."):
        return None
    key = _key(stripped)
    if key in _SKIP_HEADINGS:
        return ("skip", None)
    if key in _NICE_HEADINGS:
        return ("level", "nice")
    if key in _MUST_HEADINGS:
        return ("level", "must")
    # An unrecognised short line ending in ":" or in capitals starts a neutral section.
    if line.strip().endswith(":") or (stripped.isupper() and len(stripped.split()) <= 4):
        return ("level", "must")
    return None


def _line_level(line: str, base: JdLevel) -> JdLevel:
    """Wording can soften a line in a must-have section, or firm up one in a nice-to-have one."""
    if _NICE_WORDS.search(line):
        return "nice"
    if base == "nice" and _MUST_WORDS.search(line):
        return "must"
    return base


def _line_levels(text: str) -> list[tuple[int, int, JdLevel | None]]:
    """(start, end, level) for every line; level None means the line is skipped."""
    out: list[tuple[int, int, JdLevel | None]] = []
    base: JdLevel = "must"
    skipping = False
    offset = 0
    for line in text.split("\n"):
        start, end = offset, offset + len(line)
        offset = end + 1
        heading = _heading_level(line)
        if heading is not None:
            kind, level = heading
            skipping = kind == "skip"
            if level is not None:
                base = level
            out.append((start, end, None))
            continue
        out.append((start, end, None if skipping else _line_level(line, base)))
    return out


_SENTENCE_END = re.compile(r"(?<=[.!?;])\s+|\n")


def _sentence_around(text: str, line_start: int, line_end: int, at: int) -> tuple[int, str]:
    """The sentence (or clause) of one line containing the position, with its start offset."""
    line = text[line_start:line_end]
    pos = 0
    for part in _SENTENCE_END.split(line):
        idx = line.find(part, pos)
        if idx < 0:
            continue
        pos = idx + len(part)
        if idx <= at - line_start <= idx + len(part):
            return line_start + idx, part.strip()
    return line_start, line.strip()


def match_job_description(
    jd_text: str,
    resume_skills: list[SkillStrength],
    taxonomy: Taxonomy | None = None,
    matcher: SkillMatcher | None = None,
) -> JdMatchResponse:
    if taxonomy is None:
        taxonomy = load_data()[0]
    matcher = matcher or default_matcher()
    text = normalize(jd_text)
    by_id = {s.id: s for s in taxonomy.skills}
    have = {s.skill_id: s.strength for s in resume_skills if s.skill_id in by_id}

    lines = _line_levels(text)
    single = [Section(name="other", heading=None, start=0, end=len(text))]
    # skill id -> (level, mention, line bounds)
    found: dict[str, tuple[JdLevel, int, int, str, int, int]] = {}
    for m in find_mentions(text, single, matcher):
        if m.via != "exact":
            continue
        line = next(((s, e, lv) for s, e, lv in lines if s <= m.start <= e), None)
        if line is None or line[2] is None:
            continue
        level = line[2]
        known = found.get(m.skill_id)
        # A skill asked for as a must-have anywhere counts as one; otherwise keep the first place.
        if known is None or (known[0] == "nice" and level == "must"):
            found[m.skill_id] = (level, m.start, m.end, m.text, line[0], line[1])

    requirements: list[JdRequirement] = []
    earned = maximum = 0.0
    for skill_id, (level, start, end, matched, ls, le) in found.items():
        skill = by_id[skill_id]
        strength = have.get(skill_id, 0.0)
        status: JdStatus = (
            "matched" if strength >= 1.0 else "partial" if strength > 0 else "missing"
        )
        sentence_start, sentence = _sentence_around(text, ls, le, start)
        weight = JD_WEIGHTS[level]
        earned += weight * strength
        maximum += weight
        requirements.append(
            JdRequirement(
                skill_id=skill_id,
                name=skill.name,
                category=skill.category,
                level=level,
                status=status,
                strength=strength,
                start=start,
                end=end,
                matched_text=matched,
                sentence=sentence,
                sentence_start=sentence_start,
            )
        )
    requirements.sort(key=lambda r: (r.level != "must", r.status == "matched", r.start))
    extra = sorted(
        (
            JdExtraSkill(skill_id=sid, name=by_id[sid].name)
            for sid, strength in have.items()
            if strength > 0 and sid not in found
        ),
        key=lambda e: e.name,
    )
    return JdMatchResponse(
        engine_version=ENGINE_VERSION,
        taxonomy_version=taxonomy.version,
        text_length=len(jd_text),
        match_percent=round(100 * earned / maximum, 1) if maximum else 0.0,
        earned=round(earned, 2),
        maximum=float(maximum),
        requirements=requirements,
        extra=extra,
    )
