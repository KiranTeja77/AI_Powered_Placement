"""Ask Gemini for notes on the plans of the 18 development resumes; report what passed the checks.

    (from apps/api)  ./mvnw test -Dtest=RoadmapEvaluationTest   writes target/roadmap-plans.json
    (from apps/ai-service)
    GEMINI_API_KEY=... uv run python -m ml.roadmap.evaluate_notes [--plans PATH] [--sleep 8]

Only ml/dev is involved (the plans come from its resumes), and the prompt may only be changed
against it; ml/eval is never read. The model is sent what the product sends: task ids, weeks,
kinds and titles, and never a resume. The output holds the notes (the plans are synthetic), how
many pieces failed a check and why, the latency and the number of calls made. Nothing is written
about the key.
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
from app.llm.provider import GeminiProvider
from app.llm.roadmap_notes import roadmap_notes
from app.schemas import NotesTask, RoadmapNotesRequest

HERE = Path(__file__).resolve().parent
DEFAULT_PLANS = HERE.parents[2] / "api" / "target" / "roadmap-plans.json"
DEFAULT_OUT = HERE / "results" / "notes_run.json"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--plans", type=Path, default=DEFAULT_PLANS)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument(
        "--sleep", type=float, default=8.0, help="seconds between calls (free tier)"
    )
    parser.add_argument("--timeout", type=float, default=GEMINI_TIMEOUT_SECONDS)
    parser.add_argument("--model", default=GEMINI_MODEL, help="Gemini model code")
    args = parser.parse_args()

    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key:
        print("GEMINI_API_KEY is not set: nothing was run.", file=sys.stderr)
        return 2
    provider = GeminiProvider(key, args.model, args.timeout)
    taxonomy, _ = load_data()
    plans = json.loads(args.plans.read_text(encoding="utf-8"))

    rows: list[dict[str, object]] = []
    for plan in plans:
        request = RoadmapNotesRequest(
            weekly_hours=plan["weekly_hours"],
            tasks=[NotesTask(**t) for t in plan["tasks"]],
        )
        started = time.perf_counter()
        result = roadmap_notes(request, provider, taxonomy)
        seconds = time.perf_counter() - started
        rows.append(
            {
                "resume": plan["resume"],
                "tasks": len(request.tasks),
                "weeks": len({t.week for t in request.tasks}),
                "status": result.status,
                "seconds": round(seconds, 2),
                "summary_kept": result.summary is not None,
                "tips_kept": len(result.week_tips),
                "dropped": result.dropped,
                "drop_reasons": result.drop_reasons,
                "summary": result.summary,
                "week_tips": [t.model_dump() for t in result.week_tips],
            }
        )
        print(
            f"{plan['resume']}: {result.status}, "
            f"summary {'kept' if result.summary else 'dropped'}, "
            f"tips {len(result.week_tips)}, dropped {result.dropped}, {seconds:.1f}s",
            flush=True,
        )
        time.sleep(args.sleep)

    ok = [r for r in rows if r["status"] == "ok"]
    kept = sum(int(r["tips_kept"]) + (1 if r["summary_kept"] else 0) for r in ok)  # type: ignore[call-overload]
    dropped = sum(int(r["dropped"]) for r in ok)  # type: ignore[call-overload]
    reasons: dict[str, int] = {}
    for r in ok:
        for reason, n in r["drop_reasons"].items():  # type: ignore[attr-defined]
            reasons[reason] = reasons.get(reason, 0) + n
    times = sorted(float(r["seconds"]) for r in ok)  # type: ignore[arg-type]
    summary = {
        "model": provider.model,
        "plans": len(rows),
        "answered": len(ok),
        "calls_made": len(rows),
        "pieces_produced": kept + dropped,
        "pieces_kept": kept,
        "pieces_dropped": dropped,
        "drop_rate": round(dropped / (kept + dropped), 3) if kept + dropped else None,
        "drop_reasons": reasons,
        "plans_with_a_summary": sum(1 for r in ok if r["summary_kept"]),
        "latency_mean_s": round(statistics.mean(times), 2) if times else None,
        "latency_p50_s": round(statistics.median(times), 2) if times else None,
        "latency_max_s": round(max(times), 2) if times else None,
        "statuses": {
            s: sum(1 for r in rows if r["status"] == s) for s in {str(r["status"]) for r in rows}
        },
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        json.dumps({"summary": summary, "rows": rows}, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
