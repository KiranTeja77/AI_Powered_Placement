"""Time POST /analyze over HTTP against a running service, on the 40 held-out resumes.

    uv run python -m ml.semantic.http_latency http://127.0.0.1:8100 [rounds]

One warm-up request, then every resume is sent `rounds` times (default 3). Prints p50 and p95 in
milliseconds. This measures the analyzer alone; the Spring API adds its own time on top.
"""

import statistics
import sys
import time

import httpx

from ml.eval.evaluate import HERE, load_labels


def main() -> None:
    base = sys.argv[1]
    rounds = int(sys.argv[2]) if len(sys.argv) > 2 else 3
    texts = [
        (HERE / "resumes" / f"{key}.txt").read_text(encoding="utf-8") for key in load_labels(HERE)
    ]
    times: list[float] = []
    with httpx.Client(base_url=base, timeout=60) as client:
        client.post("/analyze", json={"text": texts[0]}).raise_for_status()
        for _ in range(rounds):
            for text in texts:
                started = time.perf_counter()
                client.post("/analyze", json={"text": text}).raise_for_status()
                times.append((time.perf_counter() - started) * 1000)
    ordered = sorted(times)
    p95 = ordered[min(len(ordered) - 1, round(0.95 * (len(ordered) - 1)))]
    print(
        f"{len(times)} requests: p50 {statistics.median(times):.1f} ms, p95 {p95:.1f} ms, "
        f"max {max(times):.1f} ms"
    )


if __name__ == "__main__":
    main()
