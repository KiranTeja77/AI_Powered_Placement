"""Sanity checks for the two other semantic scores, on the held-out resumes (no tuning).

    uv run python -m ml.semantic.other_scores

1. Role fit: does the role the semantic score ranks first suit the resume's branch, compared with
   the role the rule readiness ranks first?
2. Job match: is the overall resume-to-job similarity higher for a job in the resume's own field?
"""

import json
from pathlib import Path
from statistics import mean

from app.pipeline.analyze import analyze
from app.pipeline.jd import match_job_description
from app.pipeline.semantic import add_jd_semantics
from app.schemas import SkillStrength
from ml.eval.engines import semantic_index
from ml.eval.evaluate import HERE, load_labels

# Which role branch codes suit each evaluation branch. Non-technical has no matching role family.
BRANCH_CODES = {
    "CSE/IT": {"CSE", "IT"},
    "ECE": {"ECE"},
    "EEE": {"EEE"},
    "Mechanical": {"MECH"},
    "Civil": {"CIVIL"},
}
JD_DIR = Path(__file__).parent / "jd_samples"


def main() -> None:
    index = semantic_index()
    labels = load_labels(HERE)
    roles = json.loads((Path(__file__).parents[2] / "data" / "roles.json").read_text("utf-8"))
    branches = {r["id"]: set(r["branches"]) for r in roles["roles"]}
    rule_ok = semantic_ok = rule_same = n = 0
    similarity: dict[tuple[str, str], list[float]] = {}
    jds = {p.stem: p.read_text(encoding="utf-8") for p in sorted(JD_DIR.glob("*.txt"))}
    for key, label in labels.items():
        text = (HERE / "resumes" / f"{key}.txt").read_text(encoding="utf-8")
        result = analyze(text, [], semantic=index)
        group = label["branch"]
        if group in BRANCH_CODES:
            n += 1
            by_rules = max(result.roles, key=lambda r: r.score)
            by_meaning = max(result.roles, key=lambda r: r.semantic_fit or 0.0)
            rule_ok += bool(branches[by_rules.role_id] & BRANCH_CODES[group])
            semantic_ok += bool(branches[by_meaning.role_id] & BRANCH_CODES[group])
            rule_same += by_rules.role_id == by_meaning.role_id
        skills = [SkillStrength(skill_id=s.id, strength=s.strength) for s in result.skills]
        for name, jd in jds.items():
            match = add_jd_semantics(match_job_description(jd, skills), index, jd, text)
            similarity.setdefault((group, name), []).append(match.semantic_similarity or 0.0)
    print(f"Role fit, top-1 role suits the branch ({n} technical resumes):")
    print(f"  by rule readiness   : {rule_ok}/{n}")
    print(f"  by semantic fit     : {semantic_ok}/{n}")
    print(f"  same top role       : {rule_same}/{n}")
    print("\nMean resume-to-job similarity by resume branch and job:")
    for group in ["CSE/IT", "ECE", "EEE", "Mechanical", "Civil", "Non-technical"]:
        row = ", ".join(f"{name} {mean(similarity[(group, name)]):.3f}" for name in jds)
        print(f"  {group:14s} {row}")


if __name__ == "__main__":
    main()
