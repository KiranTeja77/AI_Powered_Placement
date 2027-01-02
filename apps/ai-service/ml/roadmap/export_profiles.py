"""Write the development resumes' analyses to a JSON file the roadmap evaluation reads.

    uv run python -m ml.roadmap.export_profiles

Only ml/dev is used; ml/eval is never read. Each resume is analysed by the rule engine with no
target role chosen, which is what the product does for a student with no saved interests: the
roles are the best-fit ones. The file holds skill ids, grades and role gaps, never resume text,
and the resumes are synthetic. The Java evaluation (RoadmapEvaluationTest) feeds these profiles
to the planner.
"""

from __future__ import annotations

import json
from pathlib import Path

from app.pipeline.analyze import analyze

DEV = Path(__file__).resolve().parent.parent / "dev" / "resumes"
OUT = (
    Path(__file__).resolve().parents[4]
    / "apps"
    / "api"
    / "src"
    / "test"
    / "resources"
    / "roadmap"
    / "dev_profiles.json"
)


def main() -> int:
    profiles = []
    for path in sorted(DEV.glob("*.txt")):
        analysis = analyze(path.read_text(encoding="utf-8"), [])
        profiles.append(
            {
                "resume": path.stem,
                "skills": [
                    {"id": s.id, "name": s.name, "grade": s.grade, "strength": s.strength}
                    for s in analysis.skills
                    if s.counts_toward_score
                ],
                "roles": [
                    {
                        "roleId": r.role_id,
                        "name": r.name,
                        "score": r.score,
                        "items": [
                            {
                                "skillId": i.skill_id,
                                "name": i.name,
                                "importance": i.importance,
                                "status": i.status,
                                "strength": i.strength,
                            }
                            for i in r.items
                        ],
                    }
                    for r in analysis.roles
                ],
                "suggestions": [
                    {"id": s.id, "priority": s.priority, "message": s.message, "reason": s.reason}
                    for s in analysis.suggestions
                    if s.priority == "high"
                ][:2],
            }
        )
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps({"engine": analysis.engine_version, "profiles": profiles}, indent=1) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    print(f"{len(profiles)} profiles -> {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
