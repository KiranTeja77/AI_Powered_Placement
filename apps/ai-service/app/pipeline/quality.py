"""Stage 9: how well the resume is written, as four sub-scores and the checks behind them.

    structure  which sections are present and whether the length is sensible
    impact     do bullets start with an action verb, show a number and name a tool
    evidence   how many skills are shown in use rather than only listed
    contact    email, phone, LinkedIn and GitHub

Every check says whether it passed, how serious it is if not, a plain message, and, when it points
at something in the text, the character range it refers to (resume[start:end]). Fixed rules only:
there is no language model here, and nothing is inferred beyond what the text contains.
"""

import re

from app.pipeline.segment import section_at
from app.schemas import (
    DetectedSkill,
    Fields,
    Link,
    Quality,
    QualityCheck,
    QualityGroup,
    QualityScore,
    Section,
    Severity,
    Span,
)

WEIGHTS: dict[QualityGroup, float] = {
    "structure": 0.25,
    "impact": 0.35,
    "evidence": 0.25,
    "contact": 0.15,
}
LABELS: dict[QualityGroup, str] = {
    "structure": "Structure",
    "impact": "Impact",
    "evidence": "Skills evidence",
    "contact": "Contact and links",
}

MIN_WORDS = 150
MAX_WORDS = 900
MAX_BULLET_FINDINGS = 8
MAX_LISTED_FINDINGS = 6

_BULLET_MARK = re.compile(r"^(\s*)(?:[•·►▪●○◆■□▶>*]|-)\s+")
_NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?")
_YEAR = re.compile(r"(?:19|20)\d{2}")

# Phrases that open a bullet but say what the person was near, not what they did.
_WEAK_STARTS = (
    "worked on",
    "worked with",
    "worked in",
    "responsible for",
    "involved in",
    "helped",
    "participated in",
    "tasked with",
    "duties included",
    "was part of",
    "part of",
    "assisted in",
    "assisted with",
)
# Verbs that do not end in "ed".
_IRREGULAR_VERBS = frozenset(
    """built led ran wrote made won drove taught began spoke chose set cut put sent held
    brought led shaped grew spent saw took found developed""".split()
)
# Words ending in "ed" that are not action verbs when they open a bullet.
_NOT_VERBS = frozenset({"need", "speed", "seed", "feed", "embed", "red", "bed", "shed", "proceed"})


def _starts_with_action_verb(body: str) -> bool:
    lowered = body.lower()
    if any(lowered.startswith(p + " ") or lowered == p for p in _WEAK_STARTS):
        return False
    words = re.findall(r"[a-z]+", lowered)
    if not words:
        return False
    first = words[0]
    if first in _IRREGULAR_VERBS:
        return True
    return first.endswith("ed") and len(first) > 3 and first not in _NOT_VERBS


def _has_number(body: str) -> bool:
    return any(not _YEAR.fullmatch(m.group()) for m in _NUMBER.finditer(body))


class _Bullet:
    __slots__ = ("start", "end", "body")

    def __init__(self, start: int, end: int, body: str) -> None:
        self.start, self.end, self.body = start, end, body


def _bullets(text: str, sections: list[Section], fields: Fields) -> list[_Bullet]:
    """Bullet lines in the projects and experience sections.

    Where a section has marked bullets (-, •, *), only those count: the other lines are titles and
    dates. Where it has none, sentence-length lines count instead.
    """
    titles = {t.start for t in fields.project_titles}
    headings = {s.start for s in sections if s.heading is not None}
    lines: list[tuple[int, int, str, bool, int]] = []  # start, end, body, marked, section start
    offset = 0
    for line in text.split("\n"):
        start, end = offset, offset + len(line)
        offset = end + 1
        section = section_at(sections, start)
        if not line.strip() or section not in ("projects", "experience") or start in headings:
            continue
        mark = _BULLET_MARK.match(line)
        if mark:
            lines.append(
                (start + mark.end(), end, line[mark.end() :].strip(), True, _owner(sections, start))
            )
        elif "|" not in line and not any(start <= t < end for t in titles):
            body = line.strip()
            if len(body.split()) >= 8:
                lead = len(line) - len(line.lstrip())
                lines.append((start + lead, end, body, False, _owner(sections, start)))
    marked_sections = {owner for _, _, _, marked, owner in lines if marked}
    return [
        _Bullet(start, end, body)
        for start, end, body, marked, owner in lines
        if marked or owner not in marked_sections
    ]


def _owner(sections: list[Section], offset: int) -> int:
    """The start of the section containing a position."""
    return max((s.start for s in sections if s.start <= offset), default=0)


def _ratio_score(passed: float, total: float) -> float:
    return 0.0 if total == 0 else round(100.0 * passed / total, 1)


# --------------------------------------------------------------------------- the four groups


def _structure(text: str, sections: list[Section]) -> tuple[float, list[QualityCheck]]:
    names = {s.name for s in sections}
    words = len(text.split())
    rules: list[tuple[str, bool, int, Severity, str, str]] = [
        (
            "education",
            "education" in names,
            3,
            "high",
            "Add an Education section.",
            "Education section found.",
        ),
        (
            "skills",
            "skills" in names,
            3,
            "high",
            "Add a Skills section so recruiters can scan your tools.",
            "Skills section found.",
        ),
        (
            "work",
            bool(names & {"projects", "experience"}),
            3,
            "high",
            "Add a Projects or Experience section to show what you have built or done.",
            "Projects or experience section found.",
        ),
        (
            "summary",
            "summary" in names,
            1,
            "low",
            "A two-line summary at the top helps a reader place you quickly.",
            "Summary found.",
        ),
        (
            "certifications",
            bool(names & {"certifications", "achievements"}),
            1,
            "low",
            "Add certifications or achievements if you have any.",
            "Certifications or achievements found.",
        ),
        (
            "length",
            MIN_WORDS <= words <= MAX_WORDS,
            2,
            "medium" if words < MIN_WORDS else "low",
            f"The resume has {words} words. Aim for {MIN_WORDS} to {MAX_WORDS}: one or two pages.",
            f"Length is reasonable ({words} words).",
        ),
    ]
    checks: list[QualityCheck] = []
    earned = total = 0
    for key, ok, weight, severity, bad, good in rules:
        total += weight
        earned += weight if ok else 0
        checks.append(
            QualityCheck(
                id=f"structure:{key}",
                group="structure",
                passed=ok,
                severity=severity,
                message=good if ok else bad,
            )
        )
    return _ratio_score(earned, total), checks


def _impact(
    text: str, sections: list[Section], fields: Fields, skills: list[DetectedSkill]
) -> tuple[float, list[QualityCheck]]:
    bullets = _bullets(text, sections, fields)
    if not bullets:
        return 0.0, [
            QualityCheck(
                id="impact:no-bullets",
                group="impact",
                passed=False,
                severity="high",
                message="No bullet points found under Projects or Experience. "
                "Describe what you did in short bullets that start with a verb.",
            )
        ]
    evidence_starts = [e.start for s in skills if s.counts_toward_score for e in s.evidence]
    checks: list[QualityCheck] = []
    points = 0.0
    verbs = numbers = tools = 0
    findings = 0
    for b in bullets:
        has_verb = _starts_with_action_verb(b.body)
        has_number = _has_number(b.body)
        has_tool = any(b.start <= s < b.end for s in evidence_starts)
        verbs += has_verb
        numbers += has_number
        tools += has_tool
        points += (40 if has_verb else 0) + (30 if has_number else 0) + (30 if has_tool else 0)
        if findings >= MAX_BULLET_FINDINGS:
            continue
        # One finding per weak bullet, naming the most useful fix first.
        sev: Severity
        if not has_verb:
            msg = "Start this bullet with an action verb such as Built, Designed or Reduced."
            sev = "medium"
        elif not has_number:
            msg = "Add a number to this bullet: users, size, time saved or a percentage."
            sev = "medium"
        elif not has_tool:
            msg = "Name the tool or technology you used in this bullet."
            sev = "low"
        else:
            continue
        findings += 1
        checks.append(
            QualityCheck(
                id=f"impact:bullet:{b.start}",
                group="impact",
                passed=False,
                severity=sev,
                message=msg,
                start=b.start,
                end=b.end,
            )
        )
    n = len(bullets)
    for key, count, label in (
        ("verbs", verbs, "start with an action verb"),
        ("numbers", numbers, "include a number"),
        ("tools", tools, "name a tool"),
    ):
        ok = count / n >= 0.7
        checks.append(
            QualityCheck(
                id=f"impact:{key}",
                group="impact",
                passed=ok,
                severity="medium",
                message=f"{count} of {n} bullets {label}"
                + ("." if ok else ". Aim for most of them."),
            )
        )
    return round(points / n, 1), checks


def _evidence(skills: list[DetectedSkill]) -> tuple[float, list[QualityCheck]]:
    counted = [s for s in skills if s.counts_toward_score]
    if not counted:
        return 0.0, [
            QualityCheck(
                id="evidence:none",
                group="evidence",
                passed=False,
                severity="high",
                message="No skills were recognised. List your skills and show them in projects.",
            )
        ]
    applied = [s for s in counted if s.grade == "applied"]
    score = _ratio_score(len(applied), len(counted))
    checks = [
        QualityCheck(
            id="evidence:share",
            group="evidence",
            passed=score >= 50,
            severity="medium",
            message=f"{len(applied)} of {len(counted)} skills are used in a project or job.",
        )
    ]
    for s in [s for s in counted if s.grade == "listed"][:MAX_LISTED_FINDINGS]:
        ev = s.evidence[0]
        checks.append(
            QualityCheck(
                id=f"evidence:listed:{s.id}",
                group="evidence",
                passed=False,
                severity="low",
                message=f"{s.name} is only listed. Mention it in a project or internship bullet.",
                start=ev.start,
                end=ev.end,
            )
        )
    return score, checks


def _contact(fields: Fields) -> tuple[float, list[QualityCheck]]:
    github = next((link for link in fields.links if link.kind == "github"), None)
    linkedin = next((link for link in fields.links if link.kind == "linkedin"), None)
    rules: list[tuple[str, Span | Link | None, int, Severity, str, str]] = [
        (
            "email",
            fields.emails[0] if fields.emails else None,
            30,
            "high",
            "Add an email address.",
            "Email found.",
        ),
        (
            "phone",
            fields.phones[0] if fields.phones else None,
            25,
            "high",
            "Add a phone number.",
            "Phone number found.",
        ),
        (
            "linkedin",
            linkedin,
            25,
            "medium",
            "Add your LinkedIn profile link.",
            "LinkedIn link found.",
        ),
        (
            "github",
            github,
            20,
            "medium",
            "Add your GitHub link so reviewers can see your code.",
            "GitHub link found.",
        ),
    ]
    checks: list[QualityCheck] = []
    earned = total = 0
    for key, span, weight, severity, bad, good in rules:
        total += weight
        earned += weight if span else 0
        checks.append(
            QualityCheck(
                id=f"contact:{key}",
                group="contact",
                passed=span is not None,
                severity=severity,
                message=good if span else bad,
                start=span.start if span else None,
                end=span.end if span else None,
            )
        )
    return _ratio_score(earned, total), checks


def assess_quality(
    text: str, sections: list[Section], fields: Fields, skills: list[DetectedSkill]
) -> Quality:
    groups: list[tuple[QualityGroup, tuple[float, list[QualityCheck]]]] = [
        ("structure", _structure(text, sections)),
        ("impact", _impact(text, sections, fields, skills)),
        ("evidence", _evidence(skills)),
        ("contact", _contact(fields)),
    ]
    scores = [
        QualityScore(group=g, label=LABELS[g], score=score, weight=WEIGHTS[g])
        for g, (score, _) in groups
    ]
    overall = round(sum(s.score * s.weight for s in scores), 1)
    return Quality(score=overall, scores=scores, checks=[c for _, (_, cs) in groups for c in cs])
