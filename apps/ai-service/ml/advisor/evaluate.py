"""Run the career advisor on every development resume and report what survived the checks.

    GEMINI_API_KEY=... uv run python -m ml.advisor.evaluate [--sleep 8] [--out PATH]

Only ml/dev is used, because the prompt may only be changed against it. ml/eval is a held-out
set and is never read here. Each resume is analysed by the rule engine, and the advisor is shown
the same structured request the product sends: skills, evidence sentences, readiness and
categories, with e-mails, phone numbers and links removed, never the resume text.

The output holds the recommendations (their quotations are sentences of the synthetic dev
resumes), the verification drop rate, the latency and the number of calls made. Nothing is
written about the key.
"""

from __future__ import annotations

import argparse
import json
import os
import statistics
import sys
import time
from pathlib import Path

from app.config import GEMINI_MODEL, GEMINI_TIMEOUT_SECONDS
from app.data import load_data
from app.llm.advisor import recommend_roles
from app.llm.provider import GeminiProvider
from app.pipeline.analyze import analyze
from app.schemas import (
    AdviceRole,
    AdviceSkill,
    AdviceSnippet,
    AnalyzeResponse,
    CategoryScore,
    RecommendRolesRequest,
)

DEV = Path(__file__).resolve().parent.parent / "dev" / "resumes"
DEFAULT_OUT = Path(__file__).resolve().parent / "results" / "dev_run.json"


def request_from(analysis: AnalyzeResponse) -> RecommendRolesRequest:
    """The structured analysis as the product builds it, with up to two sentences per skill."""
    skills = [
        AdviceSkill(
            id=s.id,
            name=s.name,
            strength=s.strength,
            grade=s.grade,
            snippets=[
                AdviceSnippet(text=text, section=section)
                for text, section in dict.fromkeys((e.snippet, e.section) for e in s.evidence)
            ][:5],
        )
        for s in analysis.skills
        if s.counts_toward_score
    ]
    roles = sorted(analysis.roles, key=lambda r: -r.score)
    category = analysis.predicted_category
    return RecommendRolesRequest(
        skills=skills,
        sections=sorted({s.name for s in analysis.sections}),
        best_fit=[AdviceRole(role_id=r.role_id, name=r.name, score=r.score) for r in roles],
        categories=[
            CategoryScore(label=c.label, probability=c.probability) for c in category.categories
        ]
        if category
        else [],
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument(
        "--sleep", type=float, default=8.0, help="seconds between calls (free tier)"
    )
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--limit", type=int, default=0, help="only the first N resumes (0 = all)")
    parser.add_argument("--timeout", type=float, default=GEMINI_TIMEOUT_SECONDS)
    parser.add_argument("--model", default=GEMINI_MODEL, help="Gemini model code")
    args = parser.parse_args()

    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        print("GEMINI_API_KEY is not set: nothing was run.", file=sys.stderr)
        return 2
    provider = GeminiProvider(key, args.model, args.timeout)
    taxonomy, catalogue = load_data()
    target_roles = [r.id for r in catalogue.roles]

    rows: list[dict[str, object]] = []
    calls = 0
    paths = sorted(DEV.glob("*.txt"))
    for path in paths[: args.limit or None]:
        analysis = analyze(path.read_text(encoding="utf-8"), target_roles)
        request = request_from(analysis)
        started = time.perf_counter()
        result = recommend_roles(request, provider, taxonomy, catalogue)
        calls += 1
        if (
            result.status == "rate_limited"
        ):  # one patient retry: the free tier allows few per minute
            time.sleep(60)
            started = time.perf_counter()
            result = recommend_roles(request, provider, taxonomy, catalogue)
            calls += 1
        seconds = time.perf_counter() - started
        rows.append(
            {
                "resume": path.stem,
                "status": result.status,
                "seconds": round(seconds, 2),
                "kept": len(result.recommendations),
                "dropped": result.dropped,
                "downgraded": result.downgraded,
                "drop_reasons": result.drop_reasons,
                "recommendations": [r.model_dump() for r in result.recommendations],
                "top_readiness": [
                    {"role": r.name, "score": round(r.score, 1)}
                    for r in sorted(analysis.roles, key=lambda r: -r.score)[:3]
                ],
            }
        )
        print(
            f"{path.stem}: {result.status}, kept {len(result.recommendations)}, "
            f"dropped {result.dropped}, downgraded {result.downgraded}, {seconds:.1f}s",
            flush=True,
        )
        time.sleep(args.sleep)

    ok = [r for r in rows if r["status"] == "ok"]
    produced = sum(int(r["kept"]) + int(r["dropped"]) for r in ok)  # type: ignore[call-overload]
    dropped = sum(int(r["dropped"]) for r in ok)  # type: ignore[call-overload]
    drop_reasons: dict[str, int] = {}
    for r in ok:
        for reason, n in r["drop_reasons"].items():  # type: ignore[attr-defined]
            drop_reasons[reason] = drop_reasons.get(reason, 0) + n
    times = sorted(float(r["seconds"]) for r in ok)  # type: ignore[arg-type]
    summary = {
        "model": provider.model,
        "resumes": len(rows),
        "answered": len(ok),
        "calls_made": calls,
        "recommendations_produced": produced,
        "dropped": dropped,
        "downgraded": sum(int(r["downgraded"]) for r in ok),  # type: ignore[call-overload]
        "drop_reasons": drop_reasons,
        "drop_rate": round(dropped / produced, 3) if produced else None,
        "latency_p50_s": round(statistics.median(times), 2) if times else None,
        "latency_p95_s": round(times[min(len(times) - 1, int(0.95 * len(times)))], 2)
        if times
        else None,
        "statuses": {
            s: sum(1 for r in rows if r["status"] == s) for s in {str(r["status"]) for r in rows}
        },
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps({"summary": summary, "rows": rows}, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
